import detailLabels from '../i18n/catalog/expense-details';

const translations = label => detailLabels.find(row => row[0] === label);

/*
 * Multilingual auto-categorization words (docs/TRANSACTION_CATEGORIES.md §6). Each entry maps a stable category id to
 * everyday words for it in MOVO's core languages (en, fil, ar, zh, es, it, de, fr, pt, ja, ko, hi) plus additional languages and local
 * services. Words are signals, not proof: categories.js still returns Needs review when signals disagree.
 *
 * Matching is script-aware (see MATCHERS):
 *  - Latin, Arabic, Devanagari and other spaced scripts match whole words, after folding case and accents
 *    ("Café" = "cafe", "Bäckerei" = "backerei"). Arabic also allows the attached article/prefixes (ال، و، ب، ل، ف).
 *  - Korean matches the start of a word, so particles may follow ("점심값", "커피를").
 *  - Chinese and Japanese have no spaces, so they match anywhere in the text.
 * Avoid words that are common in other meanings (es "luz"/"te", pt "presente", hi "बस", bare "metro"/"subway"/"visa")
 * and tax words, which also appear on ordinary receipts.
 */
export const CATEGORY_WORDS = {
  'food:water_refills': [...translations('Water refills'), 'water refill', 'water refilling', 'drinking water', 'mineral water', 'tubig refill', 'isi ulang air', 'agua potable', '桶装水'],
  'transport:ev_charging': [...translations('EV charging'), 'ev charger', 'electric vehicle charging', 'supercharger', '充电桩', 'зарядка электромобиля'],
  'health:mental_health': [...translations('Mental health'), 'psychologist', 'psychiatrist', 'counselling', 'counseling', 'psychotherapy', 'psicólogo', 'psychologue', '心理咨询', 'นักจิตวิทยา'],
  'housing:appliance_repair': [...translations('Appliance repair'), 'fridge repair', 'aircon repair', 'aircon cleaning', 'washing machine repair', 'paayos ng aircon'],
  'bills:mobile_data': [...translations('Mobile data'), 'data bundle', 'data plan', 'paket data', 'unli data', 'internet load', 'เน็ตมือถือ', '流量包'],
  'education:tutoring': [...translations('Tutoring'), 'tutor', 'tutorial lessons', 'math tutor', '家教', 'репетитор', 'กวดวิชา'],
  'health:laboratory_tests': ['blood test', 'lab tests', 'bloodwork', 'urinalysis', 'analyse de sang', 'análisis de sangre', '验血', '血液検査', 'تحليل دم'],
  'health:eye_care': ['optometrist', 'eyeglasses', 'salamin sa mata', 'contact lenses', '眼鏡', '配眼镜', 'نظارات طبية'],
  'housing:cleaning_services': ['house cleaning', 'cleaning service', 'paglilinis', 'limpieza de casa', 'ménage à domicile', '保洁', '家事代行'],
  'pets:grooming': ['pet grooming', 'dog grooming', 'cat grooming', 'peluquería canina', '宠物美容'],
  'digital:vpn_services': ['vpn subscription', 'nordvpn', 'protonvpn', 'expressvpn'],
  'work:coworking_space': ['coworking', 'co-working space', '共享办公', 'コワーキング'],
  'family:elderly_care': ['elder care', 'elderly care', 'nursing home', 'senior care', '养老院', '介護費'],
  'bills:association_dues': ['association dues', 'condo dues', 'hoa dues', '物业费', '物業費'],

  'food:groceries': ['grocery', 'sari sari store', 'namalengke', 'pamalit', 'beras', 'sembako', 'belanja bulanan', 'belanja dapur', 'siêu thị', 'ของชำ', 'ซูเปอร์มาร์เก็ต', 'продукты', 'супермаркет', 'продукти', 'boodschappen', 'market alışverişi', 'মুদিখানা', 'راشن', 'किराने का सामान', '買菜', '超市購物', 'groceries', 'grocery store', 'supermercado', 'abarrotes', 'despensa', 'verdulería', 'verduras', 'épicerie', 'supermarché', 'lebensmittel', 'supermarkt', 'supermercato', 'alimentari', 'mercearia', 'hortifruti', 'gatas', '超市', '杂货', '菜市场', '买菜', 'スーパー', '食料品', '마트', '이마트', '홈플러스', '롯데마트', '장보기', '식료품', 'بقالة', 'سوبرماركت', 'خضار', 'किराना', 'सब्ज़ी', 'सब्जी', 'राशन'],
  'food:convenience_stores': ['convenience store', 'tienda de conveniencia', 'oxxo', 'dépanneur', '便利店', 'コンビニ', '편의점'],
  'food:restaurants': ['lunch', 'dinner', 'breakfast', 'almusal', 'tanghalian', 'hapunan', 'pamahaw', 'paniudto', 'panihapon', 'makan siang', 'makan malam', 'sarapan', 'bữa trưa', 'ăn tối', 'ăn sáng', 'kaon', 'อาหารเช้า', 'อาหารกลางวัน', 'อาหารเย็น', 'обед', 'ужин', 'завтрак', 'ресторан', 'сніданок', 'обід', 'вечеря', 'kahvaltı', 'öğle yemeği', 'akşam yemeği', 'ontbijt', 'avondeten', 'দুপুরের খাবার', 'رات کا کھانا', 'chakula cha mchana', 'وجبة', 'فطار', '早茶', '午饭', 'お昼ご飯', '점심식사', 'restaurante', 'ristorante', 'brunch', 'takeout', 'takeaway', 'almuerzo', 'cena', 'desayuno', 'comida', 'déjeuner', 'dîner', 'petit-déjeuner', 'petit déjeuner', 'repas', 'mittagessen', 'abendessen', 'frühstück', 'pranzo', 'colazione', 'almoço', 'jantar', 'café da manhã', 'lanche', '餐厅', '餐廳', '饭店', '午餐', '晚餐', '早餐', '吃饭', '午饭', '晚饭', '早饭', 'レストラン', 'ランチ', 'ディナー', '昼食', '夕食', '朝食', '外食', '食堂', '居酒屋', '식당', '점심', '저녁', '아침', '외식', '레스토랑', '밥값', 'مطعم', 'غداء', 'عشاء', 'فطور', 'रेस्टोरेंट', 'खाना', 'भोजन', 'नाश्ता', 'ढाबा'],
  'food:food_delivery': ['uber eats', 'doordash', 'deliveroo', 'just eat', 'rappi', 'glovo', 'lieferando', 'ifood', 'zomato', 'swiggy', '外卖', '美团', '饿了么', '出前', 'デリバリー', 'ウーバーイーツ', '배달', '배민', '쿠팡이츠'],
  'food:coffee_and_tea': ['kopi', 'cà phê', 'กาแฟ', 'кофе', 'кава', 'kahve', 'koffie', 'chai latte', 'চা', 'کافی', '咖啡店', 'قهوه', 'चाय', 'tsaa', 'kapeng barako', 'cafetería', 'kaffee', 'caffè', 'caffe', '咖啡', '奶茶', 'コーヒー', 'カフェ', '喫茶', 'お茶', '커피', '카페', 'قهوة', 'كافيه', 'कॉफी', 'चाय'],
  'food:bakery': ['panadería', 'boulangerie', 'bäckerei', 'panetteria', 'padaria', '面包', 'パン屋', 'ベーカリー', '빵집', '베이커리', 'مخبز', 'बेकरी'],
  'food:snacks_and_desserts': ['snacks', 'dessert', 'desserts', 'ice cream', 'helado', 'postre', 'gelato', 'sorvete', '零食', '甜品', 'お菓子', 'スイーツ', '간식', '디저트', 'حلويات', 'मिठाई'],
  'food:alcohol_and_beverages': ['beer', 'wine', 'cerveza', 'vino', 'bière', 'bier', 'wein', 'birra', 'cerveja', 'vinho', '啤酒', 'ビール', '맥주', '소주', 'बीयर', 'शराब'],
  'food:fast_food': ['fast food', 'comida rápida', '麦当劳', '肯德基', 'マクドナルド', '맥도날드', '버거킹', '롯데리아', 'ماكدونالدز'],

  'transport:fuel_gas': ['krudo', 'diesel', 'bensin', 'minyak petrol', 'xăng', 'น้ำมันรถ', 'бензин', 'benzin', 'benzine', 'পেট্রোল', 'پیٹرول', 'petrol', '汽油', '加油', 'gasolinera', 'combustible', 'nafta', 'carburant', 'station-service', "plein d'essence", 'tankstelle', 'benzin', 'diesel', 'benzina', 'carburante', 'combustível', 'posto de gasolina', '加油', '汽油', 'ガソリン', '給油', '주유', '기름값', 'بنزين', 'وقود', 'पेट्रोल', 'डीजल'],
  'transport:taxi': ['такси', 'таксі', 'แท็กซี่', 'xe taxi', 'ٹیکسی', 'ট্যাক্সি', '計程車', '出租車', 'cab', 'taksi', '出租车', '計程車', '打车', 'タクシー', '택시', 'تاكسي', 'टैक्सी'],
  'transport:ride_hailing': ['cabify', 'didi', 'bolt', 'lyft', 'careem', 'rapido', '滴滴', '카카오택시'],
  'transport:public_transportation': ['pamasahe sa jeep', 'pasahe', 'bus fare', 'ongkos bus', 'kereta api', 'xe buýt', 'รถเมล์', 'รถไฟฟ้า', 'метро', 'автобус', 'электричка', 'otobüs', 'trein', 'বাস ভাড়া', 'بس کا کرایہ', 'nauli', 'jeepney fare', '公交车', '公車', 'รถไฟ', 'train', 'tram', 'autobús', 'autobus', 'pasaje', 'tren', 'subte', 'ticket de metro', 'u-bahn', 's-bahn', 'straßenbahn', 'zug', 'bahnticket', 'fahrkarte', 'treno', 'biglietto del treno', 'trem', 'ônibus', 'passagem de ônibus', '地铁', '公交', '火车', '高铁', '電車', '地下鉄', 'バス', '新幹線', '乗車券', '定期券', '지하철', '버스', '기차', '교통비', '교통카드', 'مترو', 'حافلة', 'قطار', 'मेट्रो', 'ट्रेन', 'रेल टिकट', 'बस टिकट', 'ऑटो रिक्शा'],
  'transport:ferry_tickets': ['ferry', 'ferry ticket', 'ferri', 'fähre', 'traghetto', 'balsa'],
  'transport:parking': ['estacionamiento', 'aparcamiento', 'parqueo', 'stationnement', 'parkplatz', 'parkhaus', 'parcheggio', 'estacionamento', '停车', '駐車', '주차', 'موقف سيارات', 'पार्किंग'],
  'transport:toll_fees': ['peaje', 'péage', 'maut', 'pedaggio', 'pedágio', '过路费', '高速费', '高速料金', '통행료', '하이패스', 'टोल'],
  'transport:car_maintenance': ['mechanic', 'oil change', 'taller mecánico', 'cambio de aceite', 'werkstatt', 'meccanico', 'oficina mecânica', '修车', '汽车保养', '車検', '整備', '정비', '엔진오일', 'ميكانيكي'],
  'transport:car_wash': ['car wash', 'lavado de auto', 'lavado de carro', 'autowäsche', 'lavaggio auto', 'lava-jato', '洗车', '洗車', '세차'],

  'housing:rent': ['renta sa bahay', 'bayad sa renta', 'abang sa balay', 'sewa rumah', 'sewa kos', 'tiền thuê nhà', 'ค่าเช่า', 'аренда', 'квартплата', 'оренда', 'kira bedeli', 'huur', 'বাড়ি ভাড়া', 'گھر کا کرایہ', 'kodi ya nyumba', '租金', '房屋租金', 'rent', 'renta', 'alquiler', 'arriendo', 'loyer', 'miete', 'affitto', 'aluguel', 'upa', '房租', '租金', '家賃', '월세', '전세', 'إيجار', 'किराया'],
  'housing:mortgage': ['mortgage', 'hipoteca', 'hypothèque', 'hypothek', 'mutuo', 'financiamento imobiliário', '房贷', '住宅ローン', '주택담보대출', 'رهن عقاري', 'होम लोन'],
  'housing:furniture': ['furniture', 'muebles', 'meubles', 'möbel', 'mobili', 'móveis', 'ikea', '家具', '가구', 'أثاث', 'फर्नीचर'],
  'housing:home_repairs': ['plumber', 'fontanero', 'plomero', 'plombier', 'klempner', 'idraulico', 'encanador', '水管工', '배관', 'سباك', 'प्लंबर'],

  'bills:electricity': ['bayad sa kuryente', 'bayad sa suga', 'tagihan listrik', 'bil elektrik', 'tiền điện', 'ค่าไฟ', 'электричество', 'электроэнергия', 'elektrik faturası', 'stroomkosten', 'বিদ্যুৎ বিল', 'بجلی کا بل', '電費', 'ค่าไฟฟ้า', 'electricity', 'electricidad', 'factura de luz', 'recibo de luz', 'électricité', 'strom', 'stromrechnung', 'elettricità', 'bolletta luce', 'bolletta della luce', 'conta de luz', 'energia elétrica', '电费', '電費', '電気代', '電気料金', '전기요금', '전기세', 'كهرباء', 'बिजली'],
  'bills:water': ['water bill', 'factura de agua', 'recibo de agua', "facture d'eau", 'wasserrechnung', 'bolletta acqua', "bolletta dell'acqua", 'conta de água', '水费', '水道代', '水道料金', '수도요금', '수도세', 'فاتورة الماء', 'فاتورة المياه', 'पानी का बिल'],
  'bills:gas_utility': ['gas bill', 'lpg', 'gasul', 'factura de gas', 'facture de gaz', 'gasrechnung', 'bolletta gas', 'conta de gás', '燃气费', '煤气费', 'ガス代', '가스요금', '도시가스', 'فاتورة الغاز', 'गैस बिल', 'सिलेंडर'],
  'bills:internet': ['broadband', 'wi-fi', 'fibra óptica', 'glasfaser', '宽带', '网费', 'ネット代', '光回線', '인터넷', 'انترنت', 'إنترنت', 'इंटरनेट', 'वाईफाई', 'ब्रॉडबैंड'],
  'bills:mobile_phone': ['phone bill', 'recarga', 'recarga celular', 'handyrechnung', 'handyvertrag', 'ricarica', 'crédito celular', '话费', '手机费', '携帯代', 'スマホ代', '휴대폰', '핸드폰', '통신비', 'شحن رصيد', 'रिचार्ज', 'मोबाइल रिचार्ज'],

  'shopping:clothing': ['ropa', 'camisa', 'pantalones', 'vêtements', 'chemise', 'kleidung', 'vestiti', 'abbigliamento', 'roupa', 'roupas', '衣服', '服装', '洋服', '衣類', 'ユニクロ', '옷', '의류', 'ملابس', 'قميص', 'कपड़े', 'कपडे'],
  'shopping:shoes': ['zapatos', 'zapatillas', 'chaussures', 'schuhe', 'scarpe', 'sapato', '鞋', '靴', '신발', 'حذاء', 'أحذية', 'जूते'],
  'shopping:electronics': ['electronics', 'laptop', 'computadora', 'ordenador', 'électronique', 'ordinateur', 'elektronik', 'elettronica', 'eletrônicos', '电脑', '家电', '家電', 'パソコン', '노트북', '전자제품', 'إلكترونيات', 'लैपटॉप'],
  'shopping:online_shopping': ['mercado libre', 'mercadolibre', 'mercado livre', 'aliexpress', 'temu', 'shein', 'flipkart', 'meesho', '淘宝', '京东', '拼多多', '楽天', 'アマゾン', '쿠팡', '지마켓'],
  'shopping:gifts': ['gift', 'gifts', 'pasalubong', 'regalo', 'regalos', 'cadeau', 'cadeaux', 'geschenk', 'geschenke', 'regali', '礼物', 'プレゼント', '선물', 'هدية', 'هدايا', 'उपहार', 'तोहफा'],

  'health:medicine_and_pharmacy': ['tambal', 'parmasya', 'apotek', 'ubat', 'obat', 'nhà thuốc', 'ร้านขายยา', 'ค่ายา', 'аптека', 'лекарства', 'eczane', 'apotheek', 'ওষুধ', 'دوا', 'دوائی', 'dawa', '藥房', '藥局', '药品', 'medicine', 'farmacia', 'medicamento', 'medicamentos', 'medicina', 'pharmacie', 'médicament', 'médicaments', 'apotheke', 'medikamente', 'medicinali', 'farmácia', 'drogaria', 'remédio', 'remédios', '药店', '药房', '买药', '药费', '藥局', '薬局', 'ドラッグストア', '薬代', '약국', '약값', 'صيدلية', 'دواء', 'أدوية', 'दवा', 'दवाई', 'फार्मेसी'],
  'health:doctor_consultation': ['doctor', 'médico', 'consulta médica', 'médecin', 'arzt', 'ärztin', 'medico', '看病', '诊所', '医生', '診察', 'クリニック', '의사', '진료', 'طبيب', 'دكتور', 'डॉक्टर'],
  'health:hospital': ['hôpital', 'krankenhaus', 'ospedale', '医院', '醫院', '病院', '병원', 'مستشفى', 'अस्पताल'],
  'health:dental_care': ['dentista', 'dentiste', 'zahnarzt', '牙医', '牙科', '歯医者', '歯科', '치과', 'طبيب أسنان', 'डेंटिस्ट'],
  'health:vitamins_and_supplements': ['vitamins', 'supplements', 'vitaminas', 'vitamines', 'vitamine', 'vitamina', '维生素', 'サプリ', '영양제', 'فيتامينات', 'विटामिन'],

  'lifestyle:haircut_and_barber': ['barbería', 'peluquería', 'corte de pelo', 'coiffeur', 'friseur', 'barbiere', 'parrucchiere', 'barbearia', 'cabeleireiro', '理发', '剪发', '美发', '床屋', '美容院', '散髪', '미용실', '이발', '헤어컷', 'حلاق', 'حلاقة', 'नाई'],
  'lifestyle:gym_membership': ['gimnasio', 'salle de sport', 'fitnessstudio', 'palestra', '健身房', 'ジム', '헬스장', 'صالة رياضية', 'نادي رياضي', 'जिम'],
  'lifestyle:laundry': ['lavandería', 'laverie', 'wäscherei', 'lavanderia', '洗衣', 'コインランドリー', '세탁', '빨래방', 'مغسلة', 'लॉन्ड्री', 'धुलाई'],
  'lifestyle:dry_cleaning': ['dry cleaning', 'tintorería', 'pressing', 'reinigung', 'クリーニング', '드라이클리닝'],
  'lifestyle:salon_and_spa': ['salon', 'spa', 'manicure', 'pedicure', 'salón de belleza', 'manicura', '美甲', 'ネイル', '네일'],
  'lifestyle:massage': ['massage', 'masaje', 'massaggio', 'massagem', '按摩', 'マッサージ', '마사지', 'مساج', 'मालिश'],
  'lifestyle:cosmetics': ['cosmetics', 'makeup', 'skincare', 'cosméticos', 'maquillaje', 'maquillage', 'kosmetik', 'trucco', 'maquiagem', '化妆品', '化粧品', '화장품', 'مكياج', 'मेकअप'],

  'entertainment:movies': ['cine', 'cinéma', 'kino', 'película', 'film', 'sine', '电影', '映画', '영화', 'سينما', 'فيلم', 'फिल्म', 'सिनेमा'],
  'entertainment:concerts': ['concierto', 'konzert', 'concerto', '演唱会', '音乐会', 'コンサート', '콘서트', 'حفلة', 'कॉन्सर्ट'],
  'entertainment:video_games': ['videojuegos', 'jeux vidéo', 'videospiele', 'videogiochi', 'videogame', '游戏', 'ゲーム', '게임', 'ألعاب فيديو', 'गेम'],
  'entertainment:streaming_entertainment': ['hulu', 'crunchyroll', 'bilibili', 'hotstar', '爱奇艺', '腾讯视频', '优酷', '티빙', '쿠팡플레이', 'شاهد'],
  'entertainment:books': ['book', 'books', 'bookstore', 'libro', 'libros', 'librería', 'livre', 'livres', 'librairie', 'buch', 'bücher', 'buchhandlung', 'libri', 'livro', 'livros', 'livraria', '书店', '买书', '书籍', '本屋', '書籍', '책값', '서점', 'كتاب', 'كتب', 'किताब', 'किताबें', 'पुस्तक'],

  'travel:hotels': ['hostal', 'albergue', 'auberge', 'albergo', 'pousada', 'hostel', '酒店', '宾馆', 'ホテル', '旅館', '호텔', '숙박', '모텔', 'فندق', 'होटल'],
  'travel:flights': ['vuelo', 'boleto de avión', "billet d'avion", 'flug', 'volo', 'biglietto aereo', 'voo', 'passagem aérea', '机票', '航班', '航空券', 'フライト', '항공권', '비행기', 'طيران', 'تذكرة طيران', 'फ्लाइट', 'हवाई टिकट'],
  'travel:local_tours': ['tour', 'excursión', 'excursion', 'ausflug', 'escursione', 'passeio', '旅游', '观光', 'ツアー', '観光', '관광', 'جولة'],

  'education:tuition_fees': ['matrikula', 'uang sekolah', 'học phí', 'ค่าเทอม', 'оплата обучения', 'schoolgeld', 'স্কুল ফি', 'رسوم المدرسة', '學費', 'tuition', 'matrikula', 'colegiatura', 'frais de scolarité', 'studiengebühren', 'schulgeld', 'retta scolastica', 'mensalidade escolar', '学费', '授業料', '学費', '등록금', '학원비', 'رسوم دراسية', 'الرسوم المدرسية', 'स्कूल फीस', 'ट्यूशन फीस', 'कॉलेज फीस'],
  'education:school_supplies': ['school supplies', 'stationery', 'útiles escolares', 'fournitures scolaires', 'schulsachen', 'cancelleria', 'material escolar', '文具', '文房具', '学用品', '문구', '학용품', 'قرطاسية', 'स्टेशनरी'],
  'education:online_courses': ['course', 'online course', 'udemy', 'coursera', 'curso', 'cours en ligne', 'sprachkurs', 'online-kurs', 'corso', '课程', '講座', '강의', 'دورة', 'कोर्स'],

  'fees:bank_fees': ['bank fee', 'bank fees', 'comisión bancaria', 'frais bancaires', 'kontoführungsgebühr', 'commissione bancaria', 'tarifa bancária', '手续费', '手数料', '수수료', 'رسوم بنكية', 'बैंक शुल्क'],
  'debt:credit_card_payment': ['credit card payment', 'pago de tarjeta', 'paiement carte', 'kreditkartenabrechnung', 'fatura do cartão', 'pagamento da fatura', '信用卡还款', '还信用卡', 'カード支払い', '카드값', '카드대금', 'سداد البطاقة', 'क्रेडिट कार्ड बिल'],
  'debt:personal_loan_payment': ['loan payment', 'préstamo', 'prêt', 'darlehen', 'prestito', 'empréstimo', '贷款', '还款', 'ローン', '대출', 'قرض', 'लोन', 'ऋण', 'ईएमआई', 'emi'],
  'debt:installment_payments': ['hulog', 'cuotas', 'mensualités', 'ratenzahlung', 'rata', 'parcela', '分期', '分割払い', '할부', 'أقساط', 'किस्त'],
  'debt:other_debt_payments': ['utang', 'deuda', 'dette', 'schulden', 'debito', 'dívida', '欠款', '借金', '빚', 'دين', 'कर्ज़', 'कर्ज'],
  'insurance:other_insurance': ['insurance', 'seguro de', 'seguro del', 'seguro do', 'póliza', 'apólice', 'assurance', 'versicherung', 'assicurazione', '保险', '保険', '보험', 'تأمين', 'बीमा'],
  'cash:atm_withdrawal': ['atm', 'cash withdrawal', 'cajero', 'retiro de efectivo', 'retrait', 'geldautomat', 'bancomat', 'prelievo', 'saque', 'caixa eletrônico', '取款', '取现', '現金引き出し', '출금', '현금인출', 'سحب نقدي', 'صراف', 'एटीएम', 'निकासी'],

  'family:childcare': ['daycare', 'childcare', 'guardería', 'crèche', 'kita', 'asilo nido', 'creche', '托儿所', '保育園', '어린이집', 'حضانة', 'डेकेयर'],
  'family:baby_supplies': ['diapers', 'diaper', 'nappies', 'pañales', 'couches', 'windeln', 'pannolini', 'fraldas', '尿布', '纸尿裤', 'おむつ', 'オムツ', '기저귀', 'حفاضات', 'डायपर'],
  'family:toys': ['toys', 'juguetes', 'jouets', 'spielzeug', 'giocattoli', 'brinquedos', '玩具', 'おもちゃ', '장난감', 'ألعاب أطفال', 'खिलौने'],
  'family:allowance': ['baon'],
  'pets:pet_food': ['pet food', 'dog food', 'cat food', 'comida para perro', 'croquetas', 'croquettes', 'hundefutter', 'katzenfutter', 'crocchette', 'ração', '狗粮', '猫粮', 'ドッグフード', 'キャットフード', '사료', 'طعام القطط', 'طعام الكلاب'],
  'pets:veterinary_care': ['vet', 'veterinarian', 'veterinario', 'veterinaria', 'vétérinaire', 'tierarzt', 'veterinário', '兽医', '宠物医院', '動物病院', '동물병원', 'بيطري', 'पशु चिकित्सक'],
  'gifts:charitable_donations': ['donation', 'charity', 'donación', 'donativo', 'spende', 'donazione', 'doação', '捐款', '寄付', '기부', 'تبرع', 'صدقة', 'दान'],
  'gifts:religious_donations': ['tithe', 'diezmo', 'offering', 'dízimo', 'zakat', 'زكاة'],
};

const LETTER = '\\p{L}\\p{M}\\p{N}';
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Lower-case, accent-free text for matching: "Café" → "cafe", "Straße" → "strasse", Arabic without vowel marks. */
export function foldText(value) {
  return String(value || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '').normalize('NFKC')
    .toLowerCase()
    .replace(/ß/g, 'ss').replace(/[’‘`´]/g, "'")
    .replace(/[ً-ٰٟـ]/g, '') // Arabic vowel marks and tatweel
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const HANGUL = /\p{Script=Hangul}/u;
const ARABIC = /\p{Script=Arabic}/u;

/* One compiled matcher per script group and category, built once. */
const MATCHERS = Object.entries(CATEGORY_WORDS).map(([id, words]) => {
  const folded = Array.from(new Set(words.map(foldText).filter(Boolean)));
  const pick = (test) => folded.filter(test).sort((a, b) => b.length - a.length);
  const cjk = pick(w => CJK.test(w));
  const hangul = pick(w => !CJK.test(w) && HANGUL.test(w));
  const arabic = pick(w => !CJK.test(w) && !HANGUL.test(w) && ARABIC.test(w));
  const spaced = pick(w => !CJK.test(w) && !HANGUL.test(w) && !ARABIC.test(w));
  const alt = (list) => list.map(escape).join('|');
  const res = [];
  if (spaced.length) res.push(new RegExp(`(?:^|[^${LETTER}])(${alt(spaced)})(?=$|[^${LETTER}])`, 'u'));
  if (arabic.length) res.push(new RegExp(`(?:^|[^${LETTER}])(?:[وفبل])?(?:ال)?(${alt(arabic)})(?=$|[^${LETTER}])`, 'u'));
  if (hangul.length) res.push(new RegExp(`(?:^|[^${LETTER}])(${alt(hangul)})`, 'u'));
  if (cjk.length) res.push(new RegExp(`(${alt(cjk)})`, 'u'));
  return [id, res];
});

/**
 * Category ids whose words appear in the text, as [{ id, word }]. When one matched word lies inside a longer one
 * (医院 in 宠物医院, "food" in "dog food"), only the longer, more specific word counts.
 */
export function wordHits(text) {
  const folded = foldText(text);
  if (!folded) return [];
  const hits = [];
  MATCHERS.forEach(([id, res]) => {
    for (const re of res) {
      const m = re.exec(folded);
      if (m) { hits.push({ id, word: m[1] }); break; }
    }
  });
  return hits.filter(h => !hits.some(o => o !== h && o.word.length > h.word.length && o.word.includes(h.word)));
}
