#import <UIKit/UIKit.h>

// Keep the same app target buildable with SDKs that predate vertical bars.
static inline BOOL MOVOPrefersVerticalBars(UITraitCollection * _Nonnull traits) {
#if __IPHONE_OS_VERSION_MAX_ALLOWED >= 270100
    if (@available(iOS 27.1, *)) {
        return traits.verticalBarEdge != UIVerticalBarEdgeUnspecified;
    }
#endif
    return NO;
}
