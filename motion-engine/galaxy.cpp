// MOVO's Galaxy characters in motion: the paper-plane chase of the owner's Vayad fox, in the mascot sheet and on Home.
//
// The drawings stay the flat pictures they are. For every frame this engine works out where each part of a drawing goes:
// the legs step so that a planted foot stays on its spot, the body turns through the front instead of flipping over, cape,
// hair and ears swing after it, and the plane banks into its turns and leaves a thin trail. The answer is a list of
// triangles, which src/lib/galaxyStage.js draws.
//
// It is one file without a library, compiled to WebAssembly for the website, iPhone and Android alike:
//     node motion-engine/build.cjs
// Time only moves by the clock it is given, in steps of one 240th of a second, so the same second always looks the same.

using Index = unsigned short;

namespace {

// --- Numbers -------------------------------------------------------------------------------------------------------------
constexpr float Pi = 3.14159265f, Turn = 2 * Pi;

struct Vec { float x = 0, y = 0; };
constexpr Vec operator+(Vec a, Vec b) { return {a.x + b.x, a.y + b.y}; }
constexpr Vec operator-(Vec a, Vec b) { return {a.x - b.x, a.y - b.y}; }
constexpr Vec operator*(Vec a, float k) { return {a.x * k, a.y * k}; }

constexpr float least(float a, float b) { return a < b ? a : b; }
constexpr float most(float a, float b) { return a > b ? a : b; }
constexpr float within(float v, float low, float high) { return most(low, least(high, v)); }
constexpr float mix(float a, float b, float t) { return a + (b - a) * t; }
constexpr Vec mix(Vec a, Vec b, float t) { return a + (b - a) * t; }
constexpr float squared(float v) { return v * v; }
constexpr float ease(float from, float to, float v) {
    const float t = within((v - from) / (to - from), 0, 1);
    return t * t * (3 - 2 * t);
}
float root(float v) { return __builtin_sqrtf(v); }
float size(float v) { return __builtin_fabsf(v); }
float down(float v) { return __builtin_floorf(v); }
float part(float v) { return v - down(v); }
float length(Vec v) { return root(v.x * v.x + v.y * v.y); }

float sine(float a) {
    a -= Turn * down(a / Turn + .5f);
    if (a > Pi / 2) a = Pi - a;
    if (a < -Pi / 2) a = -Pi - a;
    const float s = a * a;
    return a * (1 + s * (-1 / 6.f + s * (1 / 120.f + s * (-1 / 5040.f + s / 362880.f))));
}
float cosine(float a) { return sine(a + Pi / 2); }

float direction(float y, float x) {
    const float ax = size(x), ay = size(y), big = most(ax, ay);
    if (big < 1e-9f) return 0;
    const float r = least(ax, ay) / big, s = r * r;
    float a = r * (.99997726f + s * (-.33262347f + s * (.19354346f + s * (-.11643287f + s * (.05265332f - s * .01172120f)))));
    if (ay > ax) a = Pi / 2 - a;
    if (x < 0) a = Pi - a;
    return y < 0 ? -a : a;
}
float cornerOf(float cos) { cos = within(cos, -1, 1); return direction(root(1 - cos * cos), cos); }

/// A repeatable "random" number between 0 and 1 for the n-th speck.
float chance(int n, int salt) {
    unsigned h = unsigned(n) * 374761393u + unsigned(salt) * 668265263u;
    h = (h ^ (h >> 13)) * 1274126177u;
    return float((h ^ (h >> 16)) & 0xffff) / 65535.f;
}

/// Something with weight on a spring. Damping below 1 lets it swing past its goal once.
struct Spring {
    float value = 0, speed = 0;
    void step(float goal, float push, float hertz, float damping, float h) {
        const float w = Turn * hertz;
        speed += (w * w * (goal - value) - 2 * damping * w * speed + push) * h;
        value += speed * h;
    }
    void mirror() { value = -value; speed = -speed; }
};
struct Swing {
    Spring x, y;
    Vec now() const { return {x.value, y.value}; }
};

// --- The way they go: stops joined by smooth curves ------------------------------------------------------------------------
struct Stop { float at, x, y = 0, z = 0; };              // `z` above 0 is in front of the character, below 0 behind it
struct Way {
    const Stop* stops;
    int count;
    template <int N> constexpr Way(const Stop (&list)[N]) : stops(list), count(N) {}
};
struct Sample { Vec place, speed; float depth; };

Sample along(const Way& way, float t) {
    // On a lap the first and the last stop are the same place, so the way closes.
    const int last = way.count - 1;
    const Stop* stops = way.stops;
    int i = 0;
    while (i < last - 1 && stops[i + 1].at <= t) ++i;
    const Stop &a = stops[i], &b = stops[i + 1];
    const Stop &before = i ? stops[i - 1] : stops[last - 1], &after = i < last - 1 ? stops[i + 2] : stops[1];
    const float beforeAt = i ? before.at : before.at - 1, afterAt = i < last - 1 ? after.at : after.at + 1;
    const float span = b.at - a.at, u = within((t - a.at) / span, 0, 1);
    const auto slope = [](float p, float q, float r, float tp, float tq, float tr) {
        // Where the way turns back it stops for a moment. It never runs past its own stops.
        const float in = (q - p) / (tq - tp), out = (r - q) / (tr - tq);
        return in * out <= 0 ? 0.f : 2 * in * out / (in + out);
    };
    const auto one = [&](float p, float q, float r, float s, float& speed) {
        const float m = slope(p, q, r, beforeAt, a.at, b.at) * span, n = slope(q, r, s, a.at, b.at, afterAt) * span;
        const float c = 3 * (r - q) - 2 * m - n, d = 2 * (q - r) + m + n;
        speed = (m + u * (2 * c + 3 * d * u)) / span;
        return q + u * (m + u * (c + u * d));
    };
    Sample s;
    s.place.x = one(before.x, a.x, b.x, after.x, s.speed.x);
    s.place.y = one(before.y, a.y, b.y, after.y, s.speed.y);
    s.depth = mix(a.z, b.z, u);
    return s;
}

// The lap of the owner's Vayad fox, for the mascot sheet: shares of the time, of the stage's width from its middle and of its
// height from the top. Both crossings pass above the head.
constexpr Stop FoxPlane[] = {
    {0, .20f, .12f}, {.05f, .24f, .12f}, {.08f, .30f, .144f}, {.11f, .34f, .24f}, {.14f, .38f, .304f}, {.16f, .395f, .296f},
    {.18f, .395f, .224f}, {.20f, .38f, .128f}, {.22f, .34f, .112f}, {.26f, .26f, .116f}, {.30f, .17f, .124f}, {.32f, .12f, .128f},
    {.34f, .065f, .124f}, {.38f, -.05f, .112f}, {.42f, -.16f, .128f}, {.46f, -.27f, .232f}, {.49f, -.345f, .312f},
    {.51f, -.385f, .304f}, {.53f, -.40f, .24f}, {.55f, -.395f, .128f}, {.57f, -.36f, .112f}, {.60f, -.30f, .116f},
    {.63f, -.23f, .124f}, {.65f, -.18f, .128f}, {.67f, -.13f, .124f}, {.71f, -.02f, .112f}, {.75f, .09f, .12f}, {.78f, .16f, .128f},
    {.82f, .235f, .20f}, {.85f, .285f, .24f}, {.88f, .31f, .224f}, {.91f, .295f, .128f}, {.94f, .24f, .112f}, {.97f, .203f, .116f},
    {1, .20f, .12f}};
constexpr Stop FoxRoute[] = {
    {0, 0}, {.08f, 0}, {.14f, .035f}, {.18f, .075f}, {.22f, .135f}, {.26f, .21f}, {.30f, .255f}, {.32f, .26f}, {.34f, .255f},
    {.38f, .22f}, {.42f, .16f}, {.46f, .08f}, {.51f, -.03f}, {.55f, -.115f}, {.60f, -.225f}, {.63f, -.255f}, {.65f, -.26f},
    {.67f, -.255f}, {.71f, -.23f}, {.75f, -.18f}, {.78f, -.135f}, {.82f, -.075f}, {.85f, -.036f}, {.88f, -.01f}, {.91f, 0}, {1, 0}};

// Home: a lap round the character, in shares of the figure from the place where it stands.
constexpr Stop PlayPlane[] = {
    {0, -.66f, .92f, 1}, {.05f, -.50f, .56f, 1}, {.12f, -.38f, .27f, 1}, {.18f, -.15f, .11f, 1}, {.24f, .11f, .08f, 1}, {.30f, .37f, .17f, 1},
    {.34f, .50f, .35f, 1}, {.38f, .53f, .58f, 1}, {.42f, .43f, .82f, -1}, {.47f, .16f, .94f, -1}, {.52f, -.13f, .93f, -1}, {.56f, -.38f, .78f, -1},
    {.59f, -.50f, .55f, 1}, {.62f, -.46f, .32f, 1}, {.67f, -.24f, .13f, 1}, {.72f, .07f, .10f, 1}, {.76f, .33f, .25f, 1}, {.80f, .48f, .52f, 1},
    {.84f, .60f, .86f, 1}, {.90f, 1.10f, 1.25f, 1}, {1, 2.2f, 1.7f, 1}};
constexpr Stop PlayRoute[] = {{0, 0}, {.12f, 0}, {.30f, .10f}, {.40f, .12f}, {.60f, -.06f}, {.76f, .02f}, {.82f, .02f}, {1, 0}};

/// One performance. Times are shares of `lap`.
struct Scene {
    Way plane, route;
    float lap;
    float off, land;            // it runs between these two; before it watches, after it is happy or watches again
    float turns[3];
    float leap;                 // it jumps after the plane here, and comes down on `land`
    float spirit;               // how much it steps on the spot
    bool loops;
};
constexpr float Never = 9;
const Scene Scenes[] = {
    {FoxPlane, FoxRoute, 5.8f, .08f, .915f, {.32f, .65f, Never}, Never, 0, true},
    {PlayPlane, PlayRoute, 5.0f, .11f, .87f, {.44f, .62f, Never}, .795f, .62f, false},
};
const Scene* scene = Scenes;
constexpr float TurnTime = .34f;

// --- What the page fills in -----------------------------------------------------------------------------------------------
struct Head { float x, y, r, neck, firmX, firmY, firm; };     // `firm` is the radius of a horn or an ornament beside the head
struct Box { float u, v, w, h, x, y; };    // where a part lies in its picture, and where it belongs in the 512 x 512 pose
struct Colour { float r, g, b; };
struct Character {
    float sheetWide, sheetHigh, partsWide, partsHigh;    // sizes of the two pictures
    Head watching, running;
    float feet, floor;                                   // middle of the feet and the ground in the watching pose
    Box front, leg;
    Vec near, far;                                       // hips
    Vec joint;                                           // the hip inside the leg's picture
    float sole, heel, toe;
    float thick, cover;                                  // half the width of the thigh, and how far it reaches up unseen
    Colour speck, second, ink;
};
constexpr float Cell = 512, Under = 28;                  // a leg reaches this far up under the clothes

constexpr int MaxVertices = 4096, MaxIndices = 16384;
struct Vertex { float x, y, u, v, r, g, b, a; };          // colour already multiplied by alpha

Character character;
Vertex vertices[MaxVertices];
Index indices[MaxIndices];
int vertexCount, indexCount;
float report[16];

struct Stage { float wide, high, figure, rest, ground, scale, hand; } stage;   // `hand` is -1 for a mirrored stage

// --- Triangles -----------------------------------------------------------------------------------------------------------
int corner(Vec p, Vec uv, Colour c, float alpha) {
    if (vertexCount == MaxVertices) return MaxVertices - 1;
    vertices[vertexCount] = {p.x, p.y, uv.x, uv.y, c.r * alpha, c.g * alpha, c.b * alpha, alpha};
    return vertexCount++;
}
void triangle(int a, int b, int c) {
    if (indexCount + 3 > MaxIndices) return;
    indices[indexCount++] = Index(a);
    indices[indexCount++] = Index(b);
    indices[indexCount++] = Index(c);
}
constexpr Vec Plain = {-1, -1};                           // no picture, only the colour

/// A part of a picture on a net of `across` x `along` meshes; `put` says where each knot goes.
template <class Put> void net(float left, float top, float wide, float high, Vec shift, Vec sheet, int across, int along, float shade, Put put) {
    const int first = vertexCount;
    for (int j = 0; j <= along; ++j)
        for (int i = 0; i <= across; ++i) {
            const float x = left + wide * i / across, y = top + high * j / along;
            corner(put(x, y), {(x + shift.x) / sheet.x, (y + shift.y) / sheet.y}, {shade, shade, shade}, 1);
        }
    for (int j = 0; j < along; ++j)
        for (int i = 0; i < across; ++i) {
            const int k = first + j * (across + 1) + i, n = k + across + 1;
            triangle(k, k + 1, n);
            triangle(k + 1, n + 1, n);
        }
}

void line(Vec a, Vec b, float width, Colour c, float alpha) {
    const Vec d = b - a;
    const float l = length(d);
    if (l < 1e-4f) return;
    const Vec n = {-d.y / l * width / 2, d.x / l * width / 2}, e = d * (width / 2 / l);
    const int k = corner(a - e + n, Plain, c, alpha);
    corner(b + e + n, Plain, c, alpha);
    corner(b + e - n, Plain, c, alpha);
    corner(a - e - n, Plain, c, alpha);
    triangle(k, k + 1, k + 2);
    triangle(k, k + 2, k + 3);
}

void shadow(Vec middle, float wide, float high, float dark) {
    constexpr int Around = 28;
    constexpr float Rings[] = {.5f, 1}, Strength[] = {.55f, 0};
    const Colour c = character.ink;
    const int hub = corner(middle, Plain, c, dark);
    int inner = hub;
    for (int ring = 0; ring < 2; ++ring) {
        const int first = vertexCount;
        for (int i = 0; i < Around; ++i) {
            const float a = Turn * i / Around;
            corner(middle + Vec{cosine(a) * wide * Rings[ring], sine(a) * high * Rings[ring]}, Plain, c, dark * Strength[ring]);
        }
        for (int i = 0; i < Around; ++i) {
            const int next = (i + 1) % Around;
            if (!ring) { triangle(hub, first + i, first + next); continue; }
            triangle(inner + i, first + i, first + next);
            triangle(inner + i, first + next, inner + next);
        }
        inner = first;
    }
}

// --- The figure ----------------------------------------------------------------------------------------------------------
/// Everything that says where a point of the drawing goes in one frame.
struct Posture {
    Vec pivot, spot;            // this point of the drawing stands here on the stage
    float scale, facing;
    float lean, wide, tall;
    float yaw;                  // a shallow turn of the round parts, in radians
    float roll;                 // of the head
    float nod;
    Head head;
    float middle, trunk;        // of the body below the neck, and half its width
    Vec swing[2], tip[2];       // back and front half of cape and hair
    float flap, beat;

    Vec place(float x, float y) const {
        const float fromHead = length({x - head.x, y - head.y}), across = x - middle;
        const float body = ease(head.neck - 30, head.neck + 12, y);
        // The face is a ball and the chest a barrel, both shallow enough that no part ever folds over another.
        const float ball = .75f * head.r * most(0, 1 - squared(fromHead / head.r));
        const float barrel = .7f * trunk * most(0, 1 - squared(across / trunk)) * body;
        // Horns, crowns and hats stand above the middle of the head and stay firm. What hangs beside it is loose.
        const float free = most(0, least(fromHead - head.r, size(across) - trunk));
        const float hard = head.firm ? ease(0, 40, length({x - head.firmX, y - head.firmY}) - head.firm) : 1;
        const float loose = ease(0, 100, free) * ease(head.y - .35f * head.r, head.y + .4f * head.r, y) * hard;
        const float depth = most(ball, barrel) - 22 * loose;

        const float front = ease(-80, 80, across);
        const Vec pull = mix(swing[0], swing[1], front) + mix(tip[0], tip[1], front) * loose;
        const float ripple = flap * sine(beat - free * .042f);
        x += loose * (pull.x + .35f * ripple);
        y += loose * (pull.y + ripple);

        const float up = 1 - ease(head.neck - 28, head.neck + 16, y);
        const float hx = x - head.x, hy = y - head.neck, c = cosine(roll), s = sine(roll);
        x += up * (hx * c - hy * s - hx);
        y += up * (hx * s + hy * c - hy + nod);

        x = middle + (x - middle) * cosine(yaw) + depth * sine(yaw);
        const float px = (x - pivot.x) * wide, py = (y - pivot.y) * tall;
        const float lc = cosine(lean), ls = sine(lean);
        return {spot.x + scale * facing * (px * lc - py * ls), spot.y + scale * (px * ls + py * lc)};
    }
};

/// One foot at a moment of its stride: how far in front of the hip, how high, and how much the toes point down.
struct Foot { float forward, lift, pitch; };

Foot footAt(float phase, float duty, float reach, float energy) {
    if (phase < duty) {
        const float u = phase / duty;
        return {reach * (1 - 2 * u), 0, energy * (.45f * ease(.62f, 1, u) - .16f * (1 - ease(0, .22f, u)))};
    }
    const float u = (phase - duty) / (1 - duty), m = -reach * least(2 * (1 - duty) / duty, 3);
    const float forward = -reach + u * (m + u * (6 * reach - 3 * m + u * (2 * m - 4 * reach)));
    const float lift = .30f * (sine(Pi * u) + .32f * sine(Turn * u));
    const float pitch = .45f + .5f * ease(0, .22f, u) - 1.25f * ease(.25f, .82f, u) + .14f * ease(.85f, 1, u);
    return {forward, energy * lift, energy * pitch};
}

/// A leg from its hip to the foot. The knee and the ankle bend the one drawing of a straight leg softly, like cloth.
void leg(Vec hip, float scale, float facing, Vec ankle, float pitch, float ankleHeight, float shade, float thick) {
    const Character& c = character;
    const float whole = c.sole - c.joint.y, shaft = whole - ankleHeight;
    // A long leg bends its knee. A short, thick one would crease: it slides up under the clothes and gets a little shorter.
    const float stout = ease(.25f, .55f, c.thick / shaft), sharpest = mix(1.6f, .75f, stout);
    const float slide = within((shaft - length(ankle)) * mix(.25f, .75f, stout), 0, least(.9f * Under, .6f * c.cover));
    const float hidden = least(1, (c.cover - slide) / (Under + c.thick));
    hip.y -= slide * scale;
    ankle.y += slide;
    float reach = length(ankle);
    const float stretch = reach > shaft ? within(reach / (shaft * .998f), 1, 1.22f)
                                        : within(reach / (shaft * cosine(sharpest / 2)), 1 - .3f * stout, 1);
    const float thigh = .52f * shaft * stretch, shin = .48f * shaft * stretch;
    reach = within(reach, .3f * shaft, thigh + shin);
    const float bend = least(sharpest, cornerOf((reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin)));
    const float line = direction(ankle.x, ankle.y);
    const float upper = line + direction(shin * sine(bend), thigh + shin * cosine(bend)), lower = upper - bend;
    const float knee = .52f * shaft, soft = shaft * .34f, hock = shaft * .16f;

    constexpr int Rows = 22, Fine = 4;
    const float top = c.leg.y - c.joint.y, high = c.leg.h;
    Vec centre[Rows + 1];
    float angle[Rows + 1];
    const auto turnAt = [&](float s) {
        // What is hidden under the clothes stays upright. From the hip down the leg turns.
        const float thighTurn = upper * ease(-1.1f * Under, .12f * shaft, s);
        return mix(mix(thighTurn, lower, ease(knee - soft, knee + soft, s)), -pitch, ease(shaft - hock, shaft + hock, s));
    };
    Vec at, atHip, atAnkle;
    float s = top;
    for (int j = 0; j <= Rows; ++j) {
        centre[j] = at;
        angle[j] = turnAt(s);
        for (int k = 0; k < Fine; ++k) {
            const float h = high / (Rows * Fine), a = turnAt(s + h / 2), l = h * (s < 0 ? hidden : s < shaft ? stretch : 1);
            const Vec step = Vec{sine(a), cosine(a)} * l;
            if (s <= 0 && s + h > 0) atHip = at + step * (-s / h);
            if (s <= shaft && s + h > shaft) atAnkle = at + step * ((shaft - s) / h);
            at = at + step;
            s += h;
        }
    }
    for (Vec& p : centre) p = p - atHip;
    atAnkle = atAnkle - atHip;
    const Vec missed = ankle - atAnkle;
    const Vec shift = {c.leg.u - c.leg.x, c.leg.v - c.leg.y};
    net(c.leg.x, c.leg.y, c.leg.w, high, shift, {c.partsWide, c.partsHigh}, 6, Rows, shade, [&](float x, float y) {
        const float t = (y - c.leg.y) / high * Rows;
        const int j = int(least(t + .5f, Rows));
        const Vec middle = centre[j] + missed * ease(0, shaft, y - c.joint.y);
        const float side = (x - c.joint.x) * thick;
        const Vec p = middle + Vec{cosine(angle[j]), -sine(angle[j])} * side;
        return Vec{hip.x + scale * facing * p.x, hip.y + scale * p.y};
    });
}

// --- The runner's body, moved on in small steps ---------------------------------------------------------------------------
struct Runner {
    float clock = 0, phase = 0, facing = 1;
    float speed = 0, energy = 0, duty = .6f, reach = 0;
    float spot[2] = {0, 0}, slip[2] = {0, 0};              // where a foot came down, and what holds it there
    bool down[2] = {false, false};
    Spring haste, lean, yaw, roll, nod, squash;
    Swing back, front, backTip, frontTip;

    void turnRound() {
        facing = -facing;
        lean.mirror();
        down[0] = down[1] = false;
        Swing* const hanging[] = {&back, &front, &backTip, &frontTip};
        for (Swing* s : hanging) s->x.mirror();
    }
} runner;

/// Shares of a way become places on the stage: the sheet has its own stage, Home is measured from where the character stands.
Vec onStage(Vec p) {
    if (scene->loops) return {stage.wide * p.x, stage.high * p.y};
    return {stage.hand * p.x * stage.figure, -p.y * stage.figure};
}
float lapAt(float seconds) { return scene->loops ? part(seconds / scene->lap) : within(seconds / scene->lap, 0, 1); }
Sample planeAt(float seconds) {
    const Sample s = along(scene->plane, lapAt(seconds));
    const Vec origin = scene->loops ? Vec{stage.wide * .5f, 0} : Vec{stage.rest, stage.ground};
    return {origin + onStage(s.place), onStage(s.speed) * (1 / scene->lap), s.depth};
}

/// 0 before and after, 1 at `middle`: for a crouch or a turn that lasts `seconds`.
float around(float lap, float middle, float seconds) {
    const float u = size(lap - middle) * scene->lap / (seconds / 2);
    return u >= 1 ? 0 : ease(1, 0, u);
}
bool isRunning(float lap) { return lap >= scene->off && lap < scene->land; }
/// It starts the way it is drawn, to the right. On a mirrored stage it turns round before it sets off.
float headingAt(float lap) {
    float way = stage.hand < 0 && lap >= scene->off - .02f ? -1.f : 1.f;
    for (const float t : scene->turns) if (lap >= t) way = -way;
    if (stage.hand < 0 && lap >= scene->land) way = 1;
    return way;
}
float turningAt(float lap) {
    float most_ = 0;
    for (const float t : scene->turns) most_ = most(most_, around(lap, t, TurnTime));
    if (stage.hand < 0) most_ = most(most_, most(around(lap, scene->off - .02f, TurnTime), around(lap, scene->land, TurnTime)));
    return most_;
}
/// 1 while it runs back on the far side of its round.
float farness(float lap) {
    if (!scene->loops) return 0;
    const float gone = scene->turns[0], back = scene->turns[1];
    return ease(gone - .03f, gone + .05f, lap) - ease(back - .03f, back + .05f, lap);
}
/// How high it is in the leap, from 0 to 1.
float leapAt(float lap) {
    const float u = (lap - scene->leap) / (scene->land - scene->leap);
    return u <= 0 || u >= 1 ? 0 : 4 * u * (1 - u);
}

/// It leaps as high as the stage allows, so that the head stays in the picture.
float leapHeight() { return within(stage.ground / stage.scale - character.floor - 4, .06f * Cell, .30f * Cell); }

float legLength() { return character.sole - character.joint.y; }
float spotX(float lap) { return stage.rest + onStage(along(scene->route, lap).place).x; }

/// How far a foot belongs beside the middle of the body, before its step.
float besideMiddle(int which) { return (which ? .5f : -.5f) * (character.far.x - character.near.x) * mix(1, .55f, runner.energy); }

/// The step above fits an even speed. While the body gets faster or slower this keeps a foot on the spot where it came down.
void holdFoot(int which, float lap, float h) {
    Runner& r = runner;
    const float phase = part(r.phase + (which ? .5f : 0)), limit = .3f * legLength() * stage.scale;
    const float place = spotX(lap) + r.facing * stage.scale * (besideMiddle(which) + footAt(phase, r.duty, r.reach, r.energy).forward);
    const bool holds = phase < r.duty && r.energy > 0;
    if (!holds) r.slip[which] *= 1 - least(1, 18 * h);
    else if (r.down[which]) r.slip[which] = within(r.spot[which] - place, -limit, limit);
    else r.spot[which] = place + r.slip[which];
    r.down[which] = holds;
}

void advance(float h) {
    Runner& r = runner;
    r.clock += h;
    const float lap = lapAt(r.clock);
    if (headingAt(lap) != r.facing) r.turnRound();

    // Speed along its own nose, in picture pixels, so that a small stage and a large one move alike.
    const float ahead = onStage(along(scene->route, lap).speed).x / scene->lap / stage.scale * r.facing;
    const float before = r.haste.value;
    r.haste.step(ahead, 0, 5, 1, h);
    const float push = (r.haste.value - before) / h;
    r.speed = most(0, ahead);
    const float up = leapAt(lap);
    // It gathers itself for a moment before it leaves the ground and after it is back.
    const float ready = ease(scene->off, scene->off + .03f, lap) * (1 - ease(scene->leap - .05f, scene->leap - .01f, lap));
    r.energy = isRunning(lap) ? most(ease(15, 330, r.speed), scene->spirit * ready) * (1 - ease(0, .2f, up)) : 0;

    // Fast means longer steps first, then quicker ones. A planted foot travels exactly as far as the body.
    const float longest = .46f * legLength();
    float strides = 1.35f + .7f * r.energy;
    strides = most(strides, r.speed * .28f / (2 * longest));
    r.duty = within(r.speed > 1 ? 2 * longest * strides / r.speed : 1, .28f, .62f);
    r.reach = r.speed * r.duty / (2 * strides);
    r.phase = part(r.phase + strides * h * (r.energy > 0 ? 1 : 0));
    for (int which = 0; which < 2; ++which) holdFoot(which, lap, h);

    const float bounce = Turn * 2 * strides * r.energy;
    const float rise = cosine(2 * Turn * (r.phase - (r.duty + .5f) / 2));
    // The body's own up and down, felt by all that hangs on it. In the leap it falls freely, so cape and hair float up.
    const float jolt = -9 * bounce * bounce * rise + (up > 0 ? 5200 : 0);

    const Vec plane = planeAt(r.clock).place;
    const Vec face = {spotX(lap), stage.ground - .62f * stage.figure};
    const float beside = within((plane.x - face.x) * r.facing / (.9f * stage.figure), -1, 1);
    const float above = within((face.y - plane.y) / (.45f * stage.figure), -.6f, 1);
    const float turning = turningAt(lap);

    r.lean.step(.20f * r.energy * (1 - .6f * scene->spirit) + .10f * up + within(push * .00011f, -.16f, .16f), 0, 3.4f, .8f, h);
    r.yaw.step(.17f * beside, 0, 2.4f, .9f, h);
    r.roll.step(-.10f * above - .55f * r.lean.value, 0, 2.6f, .75f, h);
    r.nod.step(0, .22f * jolt, 4.2f, .5f, h);
    const float crouch = .14f * around(lap, scene->off, .34f) + .13f * around(lap, scene->land, .34f) + .06f * turning
        + .13f * around(lap, scene->leap - .015f, .30f) - .09f * ease(0, .5f, up);
    r.squash.step(crouch - .028f * r.energy * rise, 0, 7, .85f, h);

    // Cape and hair: the wind of running pulls them back and up, every change of speed throws them, gravity calms them.
    const float wind = r.haste.value;
    const auto hang = [&](Swing& s, Swing& tip, float share, float hertz) {
        const float w = squared(Turn * hertz);
        s.x.step(0, share * (-.045f * w * wind - .75f * push), hertz, .5f, h);
        s.y.step(0, share * (-.020f * w * size(wind) - .42f * jolt), hertz * 1.15f, .5f, h);
        tip.x.step(.8f * s.x.value, 0, hertz * .8f, .38f, h);
        tip.y.step(.8f * s.y.value, 0, hertz * .8f, .38f, h);
    };
    hang(r.back, r.backTip, 1, 2);
    hang(r.front, r.frontTip, .55f, 2.5f);
}

// --- The paper plane ------------------------------------------------------------------------------------------------------
struct Point { float x, y, z; };
constexpr Point operator+(Point a, Point b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
constexpr Point operator*(Point a, float k) { return {a.x * k, a.y * k, a.z * k}; }
constexpr float dot(Point a, Point b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
constexpr Point cross(Point a, Point b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
Point unit(Point a) { return a * (1 / root(most(1e-9f, dot(a, a)))); }

/// Five folds of paper, seen from a little above. In a turn it lies on its side, like a real one.
void paperPlane(float seconds, float half) {
    const Sample now = planeAt(seconds), soon = planeAt(seconds + .05f), late = planeAt(seconds - .05f);
    const float heading = direction(now.speed.y, now.speed.x);
    float change = direction(soon.speed.y, soon.speed.x) - direction(late.speed.y, late.speed.x);
    change -= Turn * down(change / Turn + .5f);
    const Point nose = {cosine(heading), sine(heading), 0};
    const Point above = {0, -.80f, .60f};                 // towards the top of the screen and towards the eye
    Point top = unit(above + nose * -dot(above, nose));
    const Point wing = cross(nose, top);
    const float bank = within(change * 1.5f, -.9f, .9f);
    const Point side = unit(wing * cosine(bank) + top * sine(bank));
    top = unit(top * cosine(bank) + wing * -sine(bank));

    half *= now.depth < 0 ? .86f : 1;
    const auto at = [&](float ahead, float out, float up) { return (nose * ahead + side * out + top * up) * half; };
    const Point tip = at(1.05f, 0, 0), keel = at(-.62f, 0, -.46f), left = at(-.95f, -.72f, .10f), right = at(-.95f, .72f, .10f),
                leftFold = at(-.80f, -.13f, .05f), rightFold = at(-.80f, .13f, .05f);
    struct Fold { Point a, b, c; Colour colour; };
    const Colour paper = {1, .992f, .957f}, dim = {.88f, .86f, .90f};
    const Fold folds[] = {{tip, left, leftFold, side.z < 0 ? paper : dim}, {tip, leftFold, keel, character.second},
                          {tip, rightFold, keel, character.speck}, {tip, right, rightFold, side.z < 0 ? dim : paper}};
    int order[] = {0, 1, 2, 3};
    const auto near = [&](int i) { return folds[i].a.z + folds[i].b.z + folds[i].c.z; };
    for (int i = 1; i < 4; ++i)
        for (int j = i; j > 0 && near(order[j]) < near(order[j - 1]); --j) { const int k = order[j]; order[j] = order[j - 1]; order[j - 1] = k; }
    const auto flat = [&](Point p) { return Vec{now.place.x + p.x, now.place.y + p.y}; };
    const float ink = most(1.15f, half * .095f);
    for (const int i : order) {
        const Fold& f = folds[i];
        const Vec a = flat(f.a), b = flat(f.b), c = flat(f.c);
        line(a, b, ink, character.ink, 1);
        line(b, c, ink, character.ink, 1);
        line(c, a, ink, character.ink, 1);
        const int k = corner(a, Plain, f.colour, 1);
        corner(b, Plain, f.colour, 1);
        corner(c, Plain, f.colour, 1);
        triangle(k, k + 1, k + 2);
    }
}

/// A thin ribbon where the plane has just been, and small stars that stay behind and go out.
void trail(float seconds, float half) {
    constexpr int Pieces = 26;
    constexpr float Behind = .62f;
    int last = -1;
    for (int i = 0; i <= Pieces; ++i) {
        const float u = float(i) / Pieces, t = seconds - .045f - Behind * u;
        if (t < 0) break;
        const Sample s = planeAt(t);
        const float l = most(1, length(s.speed)), width = half * .17f * (1 - u) + .3f;
        const Vec n = {-s.speed.y / l * width / 2, s.speed.x / l * width / 2};
        const float alpha = .78f * squared(1 - u);
        const int k = corner(s.place + n, Plain, character.speck, alpha);
        corner(s.place - n, Plain, character.speck, alpha);
        if (last >= 0) { triangle(last, last + 1, k); triangle(last + 1, k + 1, k); }
        last = k;
    }
    constexpr float Every = .115f, Life = 1.05f;
    const int newest = int(seconds / Every);
    for (int n = newest; n > newest - int(Life / Every) - 1 && n > 0; --n) {
        const float born = n * Every, age = (seconds - born) / Life;
        if (age <= 0 || age >= 1) continue;
        const Vec start = planeAt(born - .08f).place;
        const Vec drift = {(chance(n, 1) - .5f) * half * 1.3f, (chance(n, 2) - .35f) * half * 1.4f};
        const Vec at = start + drift * (1 - squared(1 - age));
        const float big = half * (.16f + .2f * chance(n, 3)) * sine(Pi * least(1, age * 1.25f)), thin = big * .3f;
        if (big < .15f) continue;
        const Colour colour = n % 3 ? character.speck : Colour{1, 1, 1};
        const int hub = corner(at, Plain, colour, .95f);
        for (int k = 0; k < 8; ++k) {
            const float a = Turn * k / 8, r = k % 2 ? thin : big;
            corner(at + Vec{cosine(a) * r, sine(a) * r}, Plain, colour, .95f);
        }
        for (int k = 0; k < 8; ++k) triangle(hub, hub + 1 + k, hub + 1 + (k + 1) % 8);
    }
}

// --- One picture ----------------------------------------------------------------------------------------------------------
Posture postureNow(float lap, const Head& head, Vec pivot) {
    const Runner& r = runner;
    const float turning = turningAt(lap), far = farness(lap);
    Posture p;
    p.pivot = pivot;
    p.scale = stage.scale * (1 - .055f * far);
    p.spot = {spotX(lap), stage.ground - .035f * stage.figure * far};
    p.facing = r.facing;
    p.lean = r.lean.value;
    p.tall = 1 - r.squash.value;
    p.wide = 1 + .55f * r.squash.value;
    p.yaw = r.yaw.value - .52f * turning;
    p.roll = r.roll.value;
    p.nod = r.nod.value;
    p.head = head;
    p.middle = pivot.x;
    p.trunk = .52f * head.r;
    p.swing[0] = r.back.now(), p.swing[1] = r.front.now();
    p.tip[0] = r.backTip.now(), p.tip[1] = r.frontTip.now();
    p.flap = 2.2f + 6.5f * r.energy;
    p.beat = Turn * (.55f * r.clock + 2 * r.phase);
    return p;
}

void hatOn(const Posture& p) {
    // How the head has been moved, as the six numbers of a CSS matrix over a 512 pixel square.
    const Vec o = p.place(p.head.x, p.head.y - .6f * p.head.r), x = p.place(p.head.x + 40, p.head.y - .6f * p.head.r),
              y = p.place(p.head.x, p.head.y - .6f * p.head.r - 40);
    const Vec a = (x - o) * (1 / 40.f), b = (o - y) * (1 / 40.f);
    const float ox = p.head.x, oy = p.head.y - .6f * p.head.r;
    const float m[] = {a.x, a.y, b.x, b.y, o.x - a.x * ox - b.x * oy, o.y - a.y * ox - b.y * oy};
    for (int i = 0; i < 6; ++i) report[2 + i] = m[i];
}

/// A whole drawing out of the sheet of poses, three beside each other.
void stand(float lap, int pose) {
    const Character& c = character;
    Posture p = postureNow(lap, c.watching, {c.feet, c.floor});
    // Home hands over to the still picture at the end, so the last moments come to rest exactly on it.
    const float alive = scene->loops ? 1 : 1 - ease(.93f, .985f, lap);
    const float breath = .010f * sine(Turn * runner.clock / 2.6f) * alive;
    p.tall += breath;
    p.wide -= .5f * breath;
    p.lean *= alive, p.roll *= alive, p.nod *= alive, p.yaw *= alive, p.flap *= alive;
    p.tall = mix(1, p.tall, alive), p.wide = mix(1, p.wide, alive);
    for (int i = 0; i < 2; ++i) p.swing[i] = p.swing[i] * alive, p.tip[i] = p.tip[i] * alive;
    shadow({p.spot.x, p.spot.y}, .31f * stage.figure, .05f * stage.figure, .62f);
    const Vec cell = {Cell * (pose % 3), Cell * (pose / 3)};
    net(0, 0, Cell, Cell, cell, {c.sheetWide, c.sheetHigh}, 30, 30, 1, [&](float x, float y) { return p.place(x, y); });
    hatOn(p);
}

void run(float lap) {
    const Character& c = character;
    const Runner& r = runner;
    const Vec hips = (c.near + c.far) * .5f, sheet = {c.partsWide, c.partsHigh};
    Posture p = postureNow(lap, c.running, hips);
    const float whole = legLength(), ankleHeight = .34f * whole;
    const float turning = turningAt(lap), up = leapAt(lap);
    const float rise = cosine(2 * Turn * (r.phase - (r.duty + .5f) / 2));
    const float hop = .16f * whole * turning + leapHeight() * up;
    const float hipHeight = whole * mix(.97f, .865f, r.energy) + (.03f + .075f * r.energy) * whole * rise * r.energy + hop
        - whole * .8f * most(0, r.squash.value);
    const float ground = p.spot.y;
    p.spot.y = ground - hipHeight * p.scale;

    const float air = within(hipHeight / whole - .86f, 0, .6f);
    shadow({p.spot.x, ground}, (.31f - .25f * air) * stage.figure, (.05f - .05f * air) * stage.figure, .62f - .7f * air);
    net(0, 0, Cell, Cell, {}, sheet, 30, 30, 1, [&](float x, float y) { return p.place(x, y); });

    float planted[2] = {0, 0};
    for (int which = 1; which >= 0; --which) {             // the far leg first
        Foot f = footAt(part(r.phase + (which ? .5f : 0)), r.duty, r.reach, r.energy);
        // In the leap one leg reaches forward and the other trails behind.
        const float fly = ease(0, .35f, up);
        f = {mix(f.forward, (which ? .34f : -.34f) * whole, fly), mix(f.lift, which ? .16f : .10f, fly), mix(f.pitch, which ? -.2f : .8f, fly)};
        const Vec joint = which ? c.far : c.near;
        // The hips turn a little with each step and lend the leg some of its reach.
        const Vec hip = p.place(joint.x + .16f * f.forward, joint.y);
        const float heel = c.heel - c.joint.x, toe = c.toe - c.joint.x;
        const float under = most(heel * sine(f.pitch), toe * sine(f.pitch)) + ankleHeight * cosine(f.pitch);
        const Vec foot = {p.spot.x + p.facing * p.scale * (besideMiddle(which) + f.forward) + r.slip[which],
                          ground - p.scale * (f.lift * whole + under + (which ? 5 : 0) + .92f * hop)};
        const Vec ankle = {(foot.x - hip.x) * p.facing / p.scale, (foot.y - hip.y) / p.scale};
        leg(hip, p.scale, p.facing, ankle, f.pitch, ankleHeight, which ? .87f : 1, cosine(p.yaw));
        planted[which] = foot.x;
    }
    net(c.front.x, c.front.y, c.front.w, c.front.h, {c.front.u - c.front.x, c.front.v - c.front.y}, sheet, 14, 6, 1,
        [&](float x, float y) { return p.place(x, y); });
    hatOn(p);
    report[8] = planted[0], report[9] = planted[1];
}

} // namespace

// --- What the page can ask for --------------------------------------------------------------------------------------------
#define PAGE(name) extern "C" __attribute__((export_name(#name))) auto name

/// 52 numbers in the order of `Character`.
PAGE(traits)() -> float* { return &character.sheetWide; }
PAGE(corners)() -> Vertex* { return vertices; }
PAGE(order)() -> Index* { return indices; }
/// 0 picture in use, 1 corners written, 2-7 where a hat goes, 8-9 both feet, 10-11 the plane, 12 facing, 13 middle of the figure,
/// 14 length of the scene in seconds
PAGE(facts)() -> float* { return report; }

/// Sets a scene: 0 the endless lap in the mascot sheet, 1 the lap on the spot on Home. `figure` is the size of the
/// drawing, `rest` and `ground` are where its feet stand, all in CSS pixels. `hand` is -1 to mirror.
PAGE(begin)(int which, float wide, float high, float figure, float rest, float ground, float hand) -> void {
    scene = &Scenes[which];
    stage = {wide, high, figure, rest, ground, figure / Cell, hand};
    runner = {};
    report[14] = scene->lap;
}

/// Moves on to `seconds` and writes the picture. Returns how many indices to draw.
PAGE(frame)(float seconds) -> int {
    constexpr float Step = 1 / 240.f;
    // After a long pause the chase goes on from where it stood instead of catching up.
    int steps = int((seconds - runner.clock) / Step + .5f);
    if (steps > 240) { runner.clock = seconds - 240 * Step; steps = 240; }
    for (int i = 0; i < steps; ++i) advance(Step);

    vertexCount = indexCount = 0;
    const float lap = lapAt(runner.clock), half = .115f * stage.figure;
    const Sample plane = planeAt(runner.clock);
    const auto flight = [&] { trail(runner.clock, half); paperPlane(runner.clock, half); };
    constexpr int Happy = 1, Surprised = 3;
    if (plane.depth < 0) flight();
    if (isRunning(lap)) run(lap); else stand(lap, scene->loops || lap < scene->off ? Surprised : Happy);
    if (plane.depth >= 0) flight();
    report[0] = isRunning(lap), report[1] = float(vertexCount);
    report[10] = plane.place.x, report[11] = plane.place.y, report[12] = runner.facing, report[13] = spotX(lap);
    return indexCount;
}
