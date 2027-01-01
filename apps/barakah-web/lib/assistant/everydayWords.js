/**
 * The everyday words of the app's languages in plain English, so that one reader is enough for all of them: Hindi and Urdu
 * in both scripts, Arabic in both, and the simple ones of Malay and German. Word by word and never a guess: a word that is
 * not here stays as it was typed, and the readers then ask about it. Pure text work, nothing is sent anywhere.
 */

/** "words | that | mean = English". A longer phrase is always tried before a shorter one. "~from" and "~in" stand after their word. */
const HINDI = `
aaj|aj = today
kal = yesterday
parso|parson = the day before yesterday
abhi|filhal|is waqt = now
is mahine|iss mahine|is mahine mein|is maheene|iss maheene|is month = this month
pichle mahine|pichlay mahine|pichhle mahine|guzishta mahine = last month
is saal|iss saal|is sal = this year
pichle saal|pichlay saal|pichhle saal|guzishta saal = last year
is hafte|iss hafte = this week
pichle hafte|pichlay hafte = last week
subah|shaam|raat|dopahar = .
kitna|kitne|kitni|kitnay|kitna paisa|kitne paise|kitne paisay = how much
kul|total|sab mila kar|kul mila kar = total
kahan|kahaan = where
kab = when
kaun|kaunsa|kaunsi|konsa|konsi = which
kya|kia = what
sab se zyada|sabse zyada|sab se ziada|sabse jyada = most
sab se kam|sabse kam = least
khatam hoga|khatam hogi|khatam ho jaega|khatam = finish
har mahine|har mahina|har maheene = every month
har hafte|har hafta = every week
kharch|kharcha|kharche|kharcha hua|kharch hua|kharch hue|kharch kiya|kharch kiye|kharch kia|kharch kar diye|kharch kiye hain|udaya|uraya|udaye|uraye|gaye|gaya|laga|lage|lagay = spent
mila|mile|mili|aayi|ayi|aaya|aya|aa gayi|aa gaya|a gayi|a gaya|aagayi|aagaya|jama hui|mil gaya|mil gayi|mil gaye|wasool hua = received
diya|diye|di|dia|de diya|de di|de diye|chukaya|chukaye|bhara|ada kiya|ada kiye|ada kar diya|pay kiya|pay kia = paid
kharida|kharidi|kharide|khareeda|khareedi|khareede|liya|liye|li|le liya|lia|mangwaya|mangwayi|dalwaya|dalwayi|bharwaya|bharwayi|khaya|khaye = bought
bheja|bheje|bheji|bhej diya|bhej diye|bhijwaye = sent
kamaya|kamaye|kamai|kamayi|aamdani|amdani = earned
bachaya|bachaye|bachat|bachta|bachti|bacha paye|bacha paya = saved
baaki|baqi|baki|baqaya|bacha|bache|bachi|reh gaya|reh gaye = left
qarz|qarza|karz|karza|udhaar|udhar = debt
dena|dene|deni|dena hai|dene hain|chukana|chukane = to pay
tankhwah|tankha|tankhah|tanakhwah|pagaar|pagar|talab|tankhwa = salary
likho|likh do|likh lo|likh dein|likh dena|likhna|daalo|dalo|daal do|dal do|daal dein|jodo|jod do|jorho|jor do|shamil karo|shamil kar do|note karo|note kar lo|note kar do|add karo|add kar do|add kardo|add kar dein|darj karo|darj kar do = add
hatao|hata do|hatado|hata dein|mita do|mitado|mitao|nikal do|nikaal do|delete karo|delete kar do|delete kardo|remove kar do|khatam kar do = delete
kar do|kardo|kar dein|kar dijiye|badlo|badal do|badaldo|theek karo|theek kar do|thik karo|thik kar do|sahi karo|sahi kar do|change karo|change kar do = change
dikhao|dikha do|batao|bata do|btao|bataiye|batayein = show
nahi|nahin|nai = not
doodh|dudh = milk
sabzi|sabji|sabziyan|sabzian = vegetables
rashan|raashan|sauda|kirana|kiryana = groceries
bahar khana|bahar khane|bahar khaya|bahar ka khana|bahar khane pe|hotel ka khana = eating out
khana|khaane|khane = food
chai = tea
bijli|bijlee|bijli ka bill = electricity
pani|paani = water
kiraya|kiraye|kirayah = rent
sona|sone = gold
baki raqam|baqi raqam|bacha hua|balance = balance
dawai|dawa|dawaiyan|dawaiyon|dawaai|davai = medicine
doctor = doctor
kapde|kapday|kapray|kapre|kapron|kapdon = clothes
joote|joota|jootay|jutay = shoes
petrol|petrol ka = petrol
tel = petrol
safar = travel
sadqa|sadqah|sadaqa|sadaqah|khairat = sadaqah
masjid|masjid mein = mosque
school ki fees|school fees|school ki fee|fees = school fees
bacchon ki school fees|bachon ki school fees|bacchon ki fees|bachon ki fees = school fees
bachon|bacchon|bachchon|bachche|bache ke = kids
paisa|paise|paisay|rupay|rupaye|rupaiye|raqam = money
mera|meri|mere|mujhe|mujhay|mujhko|maine|main ne|mainay|mai ne|main|apna|apne|apni = my
hum|hum ne|humne|hamne|hamara|hamari|hamare|humara|humari|humare|humein|hamein = our
mahine|maheene|mahina|har mahine = month
har mahine|hur mahine|mahana = every month
se|sey = ~from
ko = ~to
mein|me|mai|pe|par|pay = ~in
tak = until
ka|ki|ke|kay|ne|nay|hai|hain|he|tha|thi|thay|hua|hui|hue|huay|ho|hoga|raha|rahi|rahe|rahay|kar|karo|karna|kiya|kiye|kia|do|dijiye|zara|please|bhai|ji|toh|to|bhi|hi|wala|wali|wale|walay|aur|or|jo|yeh|ye|woh|wo = .
`;
const HINDI_SURE = "ko kar aaj kal parso abhi mahine maheene saal hafte kitna kitne kitni kahan kab kya sabse kharch kharcha kharche mila mili diya diye liya kharida khareeda dalwaya bharwaya bheja kamaya bachat baaki baqi baki qarz karz udhaar tankhwah tankha pagaar likho likh daalo dalo jodo hatao hata mita badlo badal theek dikhao batao nahi nahin doodh dudh sabzi sabji rashan kirana kiryana bahar khana khane bijli pani paani kiraya dawai dawa kapde kapray joote sadqa sadqah khairat paise paisay maine mera meri mere hum humne hamara hamari ka ki ke mein hai hain aayi aaya gaya gayi hua hui".split(" ");

const DEVANAGARI = `
आज = today
कल = yesterday
परसों = the day before yesterday
अभी|अब = now
इस महीने|इस माह = this month
पिछले महीने|गत माह = last month
इस साल|इस वर्ष = this year
पिछले साल|गत वर्ष = last year
इस हफ्ते|इस हफ़्ते = this week
पिछले हफ्ते = last week
कितना|कितने|कितनी|कितना पैसा|कितने पैसे = how much
कुल = total
कब = when
कहाँ|कहां = where
क्या = what
सबसे ज्यादा|सबसे ज़्यादा = most
सबसे कम = least
खर्च|खर्चा|ख़र्च|खर्च हुआ|खर्च किया|खर्च किए|खर्च हुए|लगा|लगे|उड़ाया = spent
मिला|मिले|मिली|आई|आयी|आया|आए|आ गई|आ गया|मिल गया|मिल गई = received
दिया|दिए|दी|दिये|दे दिया|चुकाया|भरा|अदा किया = paid
खरीदा|खरीदी|खरीदे|ख़रीदा|लिया|लिए|ली|लिये|डलवाया|भरवाया|मंगवाया = bought
भेजा|भेजे|भेज दिए = sent
कमाया|कमाए|कमाई|आमदनी = earned
बचाया|बचाए|बचत = saved
बाकी|बाक़ी|बचा|बचे = left
जमा = saved
कर्ज|कर्ज़|क़र्ज़|उधार = debt
तनख्वाह|तनख़्वाह|वेतन|सैलरी|पगार = salary
लिखो|लिख दो|लिख लो|डालो|डाल दो|जोड़ो|जोड़ दो|जोड़ें|नोट करो|नोट कर लो|दर्ज करो = add
हटाओ|हटा दो|मिटाओ|मिटा दो|डिलीट करो|डिलीट कर दो|निकाल दो = delete
कर दो|कर दीजिए|बदलो|बदल दो|ठीक करो|ठीक कर दो|सही करो|सही कर दो = change
दिखाओ|बताओ = show
नहीं = not
बजट से ऊपर|बजट से ज्यादा|बजट से ज़्यादा = over budget
बजट = budget
दूध = milk
सब्जी|सब्ज़ी|सब्जियां = vegetables
राशन|किराना = groceries
बाहर खाना|बाहर खाने|बाहर का खाना = eating out
खाना|खाने = food
चाय = tea
बिजली = electricity
पानी = water
किराया|किराए = rent
सोना|सोने = gold
बैलेंस|शेष|बाकी रकम = balance
बचत = savings
दवा|दवाई|दवाइयां = medicine
डॉक्टर = doctor
कपड़े|कपड़ों = clothes
जूते = shoes
पेट्रोल = petrol
सदका|सदक़ा|दान = sadaqah
मस्जिद = mosque
स्कूल फीस|स्कूल की फीस|फीस = school fees
बच्चों = kids
पैसा|पैसे|रुपए|रुपये|रुपया = money
मेरा|मेरी|मेरे|मैंने|मुझे|अपना|अपने = my
हम|हमने|हमारा|हमारी|हमारे = our
हर महीने = every month
महीने|महीना = month
से = ~from
को = ~to
में|पर|मे = ~in
का|की|के|ने|है|हैं|था|थी|थे|हुआ|हुई|हुए|कर|करो|रहे|रहा|रही|चल|और|भी|ही|जी|दो|गया|गई|गए|वाला|वाली = .
`;

/** Written after `sameLetters`, which gives Urdu and Arabic one spelling. */
const URDU = `
آج = today
کل|گزشته کل = yesterday
پرسوں = the day before yesterday
ابهی|اس وقت = now
اس مهینے|اس ماه = this month
پچهلے مهینے|گزشته ماه = last month
اس سال = this year
پچهلے سال|گزشته سال = last year
اس هفتے = this week
پچهلے هفتے = last week
کتنا|کتنے|کتنی|کتنا پیسه|کتنے پیسے = how much
کل ملا کر|مجموعی = total
کب = when
کهاں = where
کیا = what
ہر مہینے|ہر ماہ = every month
ٹیکسی = taxi
خرچ ہوئے|خرچ|خرچه|خرچ هوا|خرچ هوے|خرچ کیا|خرچ کیے|لگا|لگے = spent
ملا|ملے|ملی|آئی|آیا|آگئی|آ گئی|آگیا|آ گیا|مل گئی|مل گیا = received
دیا|دیے|دی|دئیے|ادا کیا|ادا کیے|چکایا|بهرا = paid
خریدا|خریدی|خریدے|لیا|لیے|لی|ڈلوایا|بهروایا|منگوایا = bought
بهیجا|بهیجے|بهیج دیے = sent
کمایا|کمایے|کمائی|آمدنی = earned
بچایا|بچت = saved
باقی|بچا|بچے هیں = left
قرض|قرضه|ادهار = debt
تنخواه = salary
لکهو|لکه دو|لکه لو|ڈالو|ڈال دو|جوڑو|جوڑ دو|شامل کرو|شامل کر دو|نوٹ کرو|نوٹ کر لو|درج کرو = add
هٹاو|هٹا دو|مٹاو|مٹا دو|نکال دو|ڈیلیٹ کر دو|حذف کرو|حذف کر دو = delete
کر دو|کر دیں|بدلو|بدل دو|ٹهیک کرو|ٹهیک کر دو|درست کرو|درست کر دو = change
دکهاو|بتاو = show
نهیں = not
بجٹ = budget
دوده = milk
سبزی|سبزیاں = vegetables
راشن|سودا|کریانه = groceries
باهر کهانا|باهر کهانے|باهر کا کهانا = eating out
کهانا|کهانے = food
چائے = tea
بجلی = electricity
پانی = water
کرایه|کرائے = rent
سونا|سونے = gold
بیلنس|باقی رقم = balance
بچت = savings
دوا|دوائی|دوائیاں|ادویات = medicine
ڈاکٹر = doctor
کپڑے|کپڑوں = clothes
جوتے = shoes
پٹرول|پیٹرول = petrol
صدقه|خیرات = sadaqah
مسجد = mosque
سکول فیس|اسکول فیس|سکول کی فیس|اسکول کی فیس|فیس = school fees
بچوں کی سکول فیس|بچوں کی اسکول فیس|بچوں کی فیس = school fees
بچوں = kids
پیسه|پیسے|روپے|روپیه|روپیے = rupees
میرا|میری|میرے|میں نے|مجهے|اپنا|اپنے = my
هم|هم نے|همارا|هماری|همارے = our
هر مهینے = every month
سے = ~from
کو = ~to
میں|پر|په = ~in
کا|کی|کے|نے|هے|هیں|تها|تهی|تهے|هوا|هوئی|هوے|کر|کرو|رها|رهی|رهے|اور|بهی|هی|جی|دو|گیا|گئی|گئے|والا|والی = .
`;

const ARABIC = `
اليوم|النهارده|النهاردة|انهارده|هاليوم = today
امس|امبارح|مبارح|البارحة|البارحه = yesterday
اول امس|اول امبارح = the day before yesterday
الان|دلوقتي|دلوقت|هلا|هسا|الحين = now
هذا الشهر|الشهر ده|الشهر دا|هالشهر|الشهر هذا = this month
الشهر الماضي|الشهر اللي فات = last month
هذه السنة|هذا العام|السنة دي|السنه دي|هالسنة|السنة = this year
السنة الماضية|العام الماضي|السنة اللي فاتت = last year
هذا الاسبوع|الاسبوع ده = this week
الاسبوع الماضي|الاسبوع اللي فات = last week
كم|بكام|كام|قديش|اديش|شقد = how much
مجموع|المجموع|اجمالي|الاجمالي = total
متى|امتى|ايمتى = when
وين|فين|اين = where
ما هو|ما هي|شو|ايش|ايه|ما = what
اكثر = most
اقل = least
صرفت|صرفنا|انفقت|انفقنا|صرف|مصاريف|المصاريف|مصروف|مصروفات = spent
استلمت|استلمنا|قبضت|قبضنا|وصلني|وصلنا|اجاني|جاني|نزل|نزلت|وصل = received
دفعت|دفعنا|سددت|اعطيت|تبرعت|تصدقت|ادفع = paid
اشتريت|اشترينا|جبت|شريت = bought
حولت|حولنا|بعثت|بعتت|ارسلت = sent
كسبت|كسبنا|دخل|الدخل|دخلي|دخلنا = earned
وفرت|وفرنا|بنوفر|بوفر|نوفر|ادخرت|ادخرنا|توفير|التوفير = saved
باقي|الباقي|متبقي|المتبقي|فاضل = left
كم علي|كم علينا = how much debt
دين|الدين|ديون|الديون|ديوني|قرض = debt
راتب|الراتب|راتبي|مرتب|المرتب|مرتبي|معاش|المعاش = salary
اضف|اضيف|ضيف|ضف|زيد|سجل|سجلي|اكتب|حط = add
احذف|امسح|شيل|الغ|الغي|حذف = delete
غير|غيّر|عدل|عدّل|صحح|صلح = change
ورني|وريني|اعرض|فرجيني = show
مش|مو|ليس|ليست = not
ميزانية|الميزانية = budget
حليب|لبن = milk
خضار|خضروات = vegetables
بقالة|البقالة|مقاضي|سوبرماركت|سوبر ماركت|تموين = groceries
مطعم|مطاعم|المطاعم|المطعم = restaurant
اكل|الاكل|طعام|الطعام = food
قهوة|القهوة|قهوه = coffee
شاي = tea
كهرباء|الكهرباء|كهربا = electricity
ماء|مياه|المياه|موية = water
ايجار|الايجار|اجار|الاجار = rent
رصيدي = my balance
رصيد|الرصيد = balance
ذهب|الذهب|ذهبي = gold
مدخراتي|مدخرات|المدخرات = savings
دواء|ادوية|دوا|الدواء|صيدلية = medicine
دكتور|طبيب|عيادة = doctor
ملابس|الملابس|هدوم = clothes
حذاء|احذية|جزمة = shoes
بنزين|البنزين|وقود = petrol
تاكسي|التاكسي = taxi
انترنت|النت|نت = internet
صدقة|الصدقة|تبرع = sadaqah
مسجد|المسجد|جامع = mosque
رسوم المدرسة|مصاريف المدرسة|المدرسة|مدرسة = school fees
هدية|هدايا = gift
فلوس|مال|مصاري = money
انا|لي|عندي|معي = my
احنا|نحن|عندنا|لنا = our
كل شهر|شهريا = every month
شهر|الشهر|في الشهر|بالشهر = a month
تقريبا|حوالي = about
من = from
الى|لـ = to
في|ب|على|عن = in
هو|هي|هذا|هذه|ده|دي|دا|و|قد|لقد|يا|لو سمحت|من فضلك|عشان|علشان|اللي = .
`;
/** Arabic in Latin letters and digits. */
const ARABIZI = `
el naharda|elnaharda|innaharda|ennaharda|naharda|el youm|elyoum|alyoum|al youm|al yawm|il youm|lyom|elyom = today
embare7|imbare7|mbare7|embareh|imbarih|ams|ameeh = yesterday
el shahr da|elshahr da|el shahr dah|hada el shahr|hal shahr|hashahr = this month
el shahr elly fat|el shahr eli fat|el shahr el madi = last month
el sana di|el sana de|elsana di|hal sana|hay el sana|hadi el sana|el senadi = this year
el sana elly fatet|el sana el madya = last year
kam|adeish|addeish|2adesh|bekam|bikam|2ad eh|ad eh = how much
sareft|saraft|sarafna|sarefna|sraft|saref|nafa2t = spent
dafa3t|dafa3na|dafe3t|dafa3et|dafa3 = paid
eshtaret|ishtarait|shtaret|eshtarena|geebt|gebt|jibt = bought
2abadt|abadt|2abad|estalamt|istalamt|wesel|weselni|nezel|nezlet = received
7awelt|hawelt|ba3att|ba3at = sent
wafart|waffart|bnwaffar|benwafar = saved
ba2i|baqi|fadel = left
mortab|morattab|el mortab|elmortab|ratib|rateb|el rateb|ma3ash = salary
def|deef|dif|zawed|zeed|sagel|saggel|sajjel|ektob|oktob = add
emsa7|imsa7|sheel|shil|e7zef|i7zif = delete
ghayar|ghayyar|3adel|3addel|sala7 = change
akl|el akl|elakl = food
ahwa|2ahwa|gahwa|qahwa = coffee
kahraba|kahrabaa|el kahraba = electricity
egar|igar|ijar|el egar|el igar = rent
raseedi|rasidi = my balance
raseed|rasid|el raseed|el rasid = balance
dahab|el dahab = gold
had shahr|had el shahr|had echahr|hatha el shahr|hatha shahr|hadha shahr = this month
benzin|benzeen = petrol
dawa|adweya = medicine
hedoom|malabes = clothes
ba2ala|be2ala|khodar = groceries
mat3am|mata3em = restaurant
sada2a|sadaqa = sadaqah
ana = my
e7na|ihna|i7na = our
3ala el|3ala|3al|fel|fil|fi|bel|bil = in
men|min = from
el|al|il|da|di|de|w|we|ya|howa|heya = .
`;
const ARABIZI_SURE = "naharda elnaharda ennaharda embare7 imbare7 mbare7 sareft saraft sarafna sarefna dafa3t dafa3na dafa3 eshtaret ishtarait shtaret 2abadt estalamt nezel 7awelt ba3att wafart waffart ba2i mortab morattab ratib def deef sagel saggel emsa7 imsa7 sheel e7zef ghayar 3adel 3ala ana e7na ihna i7na elly eshtarena adeish kahraba egar ijar".split(" ");

const MALAY = `
hari ini|harini = today
semalam|kelmarin = yesterday
kelmarin dulu = the day before yesterday
sekarang = now
bulan ini|bulan ni = this month
bulan lepas|bulan lalu = last month
tahun ini|tahun ni = this year
tahun lepas|tahun lalu = last year
minggu ini|minggu ni = this week
minggu lepas|minggu lalu = last week
berapa|berapa banyak = how much
jumlah|kesemua = total
bila = when
mana = where
apa = what
paling banyak|terbanyak|terbesar = most
paling sedikit = least
belanja|habis|berbelanja|guna|perbelanjaan = spent
dapat|terima|diterima|masuk|dah masuk|sudah masuk = received
bayar|dibayar|dah bayar|sudah bayar|membayar = paid
beli|dibeli|dah beli|membeli = bought
hantar|kirim|pindah|pindahkan = sent
simpan|simpanan|tabung = saved
baki|tinggal|lagi = left
hutang|pinjaman = debt
gaji = salary
tambah|catat|rekod|masukkan|tulis = add
padam|buang|hapus|batalkan = delete
tukar|ubah|betulkan = change
tunjuk|tunjukkan = show
bukan|tak|tidak = not
bajet|belanjawan = budget
susu = milk
sayur = vegetables
barang dapur|barangan dapur|runcit = groceries
makan luar|makan di luar = eating out
makan tengah hari = lunch
makan malam = dinner
sarapan = breakfast
makan|makanan = food
kopi = coffee
teh = tea
elektrik|bil elektrik|bil api = electricity
air|bil air = water
sewa|sewa rumah = rent
baki akaun = balance
emas = gold
ubat|ubat-ubatan = medicine
doktor|klinik = doctor
baju|pakaian = clothes
kasut = shoes
minyak|petrol = petrol
tol = toll
parkir|letak kereta = parking
yuran sekolah = school fees
sedekah|derma = sadaqah
masjid|surau = mosque
kereta = car
rumah = house
duit|wang = money
ringgit = ringgit
saya|aku = my
kami|kita = our
setiap bulan|tiap bulan|sebulan sekali = every month
sebulan = a month
dari|daripada|guna duit = from
ke|kepada = to
di|dalam|pada|untuk|pasal = in
ya|lah|je|jer|kan|dah|sudah|telah|yang|dan|ada|itu|ini|tolong|sila|nak = .
`;
const MALAY_SURE = "semalam harini berapa bulan tahun minggu belanja habis dapat terima bayar beli simpan simpanan tabung baki tinggal hutang gaji tambah catat rekod masukkan padam buang hapus tukar ubah betulkan bajet sayur runcit makan luar kopi elektrik sewa ubat baju kasut minyak parkir yuran sekolah sedekah duit saya kami kita untuk dari daripada jumlah tolong dah sudah".split(" ");

const GERMAN = `
heute = today
gestern = yesterday
vorgestern = the day before yesterday
jetzt|gerade|aktuell = now
diesen monat|in diesem monat|dieser monat|im monat = this month
letzten monat|im letzten monat|letzter monat = last month
dieses jahr|in diesem jahr = this year
letztes jahr|im letzten jahr = last year
diese woche = this week
letzte woche = last week
januar = january
februar = february
märz|maerz = march
mai = may
juni = june
juli = july
oktober = october
dezember = december
wie viel|wieviel|wie viele|was kostet|was kosten = how much
wie hoch = how much
insgesamt|gesamt|zusammen = total
wann = when
wo = where
was|welche|welcher|welches = what
am meisten|größte|meisten = most
am wenigsten = least
ausgegeben|ausgaben|ausgabe|gekostet|kosten = spent
bekommen|erhalten|gekommen|eingegangen|eingang|bekam|verdient|einnahmen|einkommen = received
bezahlt|gezahlt|zahlte|überwiesen für = paid
gekauft|geholt|kaufte = bought
geschickt|überwiesen|gesendet|überweisung = sent
gespart|sparen|zurückgelegt|gespart habe = saved
übrig|noch übrig|offen|noch offen|noch zu zahlen = left
schulden|schulde|kredit = debt
gehalt|lohn = salary
füge hinzu|hinzufügen|eintragen|trag ein|trage ein|notiere|notier|buche|schreib auf = add
lösche|löschen|lösch|entferne|entfernen|streiche = delete
ändere|ändern|änder|korrigiere|korrigieren = change
zeig|zeige|zeig mir|zeige mir = show
nicht|kein|keine = not
statt|anstatt = instead of
lebensmittelbudget = groceries budget
budget = budget
milch = milk
gemüse = vegetables
lebensmittel|einkauf|einkäufe|supermarkt = groceries
essen gehen|auswärts essen|auswärts = eating out
mittagessen = lunch
abendessen = dinner
frühstück = breakfast
essen = food
kaffee = coffee
tee = tea
strom|stromrechnung = electricity
wasser = water
miete = rent
für = for
kürzen|einsparen = cut
kontostand|saldo|guthaben = balance
gold = gold
erspartes|ersparnisse = savings
medikamente|medizin|apotheke = medicine
arzt = doctor
kleidung|klamotten = clothes
schuhe = shoes
benzin|tanken|getankt|sprit = petrol
friseur = haircut
versicherung = insurance
geschenk|geschenke = gift
spende|spenden = sadaqah
moschee = mosque
handy = phone
fahrkarte|bahn = public transport
geld = money
ich|mein|meine|meinen|meinem|meiner|mir|mich = my
wir|unser|unsere|unserer|unseren|uns = our
jeden monat|monatlich = every month
pro monat = a month
von|vom|aus = from
auf|zu|zum|zur|an = to
im|in|am|bei|beim|mit|per|über = in
in bar|bar = cash
hab|habe|haben|hat|ist|sind|war|waren|der|die|das|den|dem|des|ein|eine|einen|einem|und|noch|bitte|mal|schon|doch|so|es|uhr|euch|gab|gibt = .
`;
const GERMAN_SURE = "heute gestern vorgestern jetzt monat jahr woche januar februar märz juni juli oktober dezember wie viel wieviel insgesamt wann ausgegeben ausgaben bekommen erhalten gekommen bezahlt gezahlt gekauft geschickt überwiesen gespart sparen übrig schulden gehalt lohn eintragen notiere lösche löschen lösch entferne ändere korrigiere zeig nicht statt lebensmittel lebensmittelbudget einkauf mittagessen abendessen frühstück essen kaffee strom miete medikamente arzt kleidung schuhe tanken getankt friseur versicherung geschenk spende moschee geld ich mein meine habe hab für und ist noch der die das".split(" ");

const EASTERN = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९";
/** Digits as 0 to 9, and one spelling for the letters that Urdu and Arabic keyboards type in more than one way. */
export const sameLetters = (text) => String(text || "").normalize("NFC").replace(/[\u064B-\u065F\u0670\u0640\u200B-\u200F]/gu, "").replace(/[٠-٩۰-۹०-९]/g, (d) => String(EASTERN.indexOf(d) % 10)).replace(/(?<=\d)٫(?=\d)/g, ".").replace(/(?<=\d)[٬،](?=\d)/g, "")
  .replace(/[أإٱ]/g, "ا").replace(/ك/g, "ک").replace(/[يى]/g, "ی").replace(/[ہۃهھۀة]/g, "ه").replace(/ؤ/g, "و").replace(/ں/g, "ں").replace(/[’‘`´]/g, "'").replace(/[“”„]/g, '"').replace(/،/g, ",").replace(/؟/g, "?").replace(/۔/g, ".");

const table = (list) => {
  const all = list.trim().split("\n").flatMap((line) => { const [words, english] = line.split(" = "); return words.split("|").map((w) => [sameLetters(w.trim()).toLowerCase(), english.trim()]); });
  return { map: new Map([...all].reverse()), most: Math.max(...all.map(([w]) => w.split(" ").length)) };
};
const LATIN = [["hi", table(HINDI), new Set(HINDI_SURE)], ["ms", table(MALAY), new Set(MALAY_SURE)], ["de", table(GERMAN), new Set(GERMAN_SURE)], ["az", table(ARABIZI), new Set(ARABIZI_SURE)]];
const URDU_TABLE = table(URDU), ARABIC_TABLE = table(ARABIC), DEVANAGARI_TABLE = table(DEVANAGARI);
/** Letters and words only Urdu has. */
const IS_URDU = /[ٹڈڑےںگپچ]|(?:^|\s)(?:سے|کا|کی|کے|هے|میں|نے|دیا|لیا|اس|سال|مهینے|لکه|دو)(?=\s|$)/u;
/** English words that say the sentence is English after all, though "die", "was" and "in" are German too. */
const ENGLISH = new Set("the my our what how much many did do does is are was were have has had i we on at for to and of this last month year today yesterday spend spent paid pay bought buy got with from can could will would should when which where who why show me tell give add change delete remove".split(" "));

const pieces = (text) => text.match(/[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'’.,-]*[\p{L}\p{M}\p{N}]|[\p{L}\p{M}\p{N}]|\s+|[^\s\p{L}\p{M}\p{N}]/gu) || [];
function replaced(text, { map, most }) {
  const parts = pieces(text), out = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (!/[\p{L}\p{M}]/u.test(parts[i])) { out.push(parts[i]); continue; }
    let done = false;
    for (let n = most; n > 0 && !done; n -= 1) {
      // A phrase is words with single spaces between them.
      const run = parts.slice(i, i + 2 * n - 1);
      if (run.length < 2 * n - 1 || run.some((x, k) => (k % 2 ? !/^\s+$/.test(x) : !/[\p{L}\p{M}]/u.test(x)))) continue;
      const said = map.get(run.map((x) => (/^\s+$/.test(x) ? " " : x)).join("").toLowerCase());
      if (said === undefined) continue;
      out.push(said === "." ? " " : said);
      i += 2 * n - 2;
      done = true;
    }
    if (!done) out.push(parts[i]);
  }
  return out.join("").replace(/\s+/g, " ").trim();
}

/**
 * @param {string} message
 * @returns {{ text: string, language: "" | "hi" | "ms" | "de" | "az" | "ur" | "ar" | "dv" }} the message with every word known here in English
 */
export function inEverydayEnglish(message) {
  const text = sameLetters(message).replace(/\s+/g, " ").trim();
  if (/\p{Script=Devanagari}/u.test(text)) return { text: replaced(text, DEVANAGARI_TABLE), language: "dv" };
  if (/\p{Script=Arabic}/u.test(text)) { const urdu = IS_URDU.test(text) || /[ہھۂۓے]/u.test(message); return { text: replaced(text, urdu ? URDU_TABLE : ARABIC_TABLE), language: urdu ? "ur" : "ar" }; }
  const words = text.toLowerCase().match(/[\p{L}\p{M}\p{N}'-]+/gu) || [], english = words.filter((w) => ENGLISH.has(w)).length;
  const best = LATIN.map(([language, list, sure]) => ({ language, list, n: words.filter((w) => sure.has(w)).length })).sort((a, b) => b.n - a.n)[0];
  // One sure word is enough in a short message with no English beside it.
  if (!best.n || (best.n === 1 && words.length > 6 && english > 1) || english > best.n * 2 + 1) return { text, language: "" };
  return { text: replaced(text, best.list), language: best.language };
}

/* ---------- Names written in another script ---------- */

const SOUND = { ب: "b", پ: "p", ت: "t", ٹ: "t", ث: "s", ج: "j", چ: "ch", ح: "h", خ: "kh", د: "d", ڈ: "d", ذ: "z", ر: "r", ڑ: "r", ز: "z", ژ: "z", س: "s", ش: "sh", ص: "s", ض: "z", ط: "t", ظ: "z", ع: "", غ: "g", ف: "f", ق: "k", ک: "k", گ: "g", ل: "l", م: "m", ن: "n", ں: "n", ه: "h",
  क: "k", ख: "kh", ग: "g", घ: "g", च: "ch", छ: "ch", ज: "j", झ: "j", ट: "t", ठ: "t", ड: "d", ढ: "d", ण: "n", त: "t", थ: "t", द: "d", ध: "d", न: "n", प: "p", फ: "f", ब: "b", भ: "b", म: "m", र: "r", ल: "l", व: "v", श: "sh", ष: "sh", स: "s", ह: "h", "ं": "n" };
/** The consonants alone, as heard: "میزان" and "Meezan" are both "mzn". */
export const soundOf = (word) => [...sameLetters(word).toLowerCase()].map((c) => SOUND[c] ?? c).join("").replace(/[^a-z]/g, "").replace(/c(?!h)|q/g, "k").replace(/ph/g, "f").replace(/w/g, "v").replace(/(?<=.)h/g, "").replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");
/** Words in another script that are one of these names, put in the name's own letters. */
export function withNames(text, names) {
  if (!/[\p{Script=Arabic}\p{Script=Devanagari}]/u.test(text)) return text;
  const known = names.map((n) => [n, soundOf(n)]).filter(([, s]) => s.length > 2), parts = text.split(" "), foreign = (w) => /[\p{Script=Arabic}\p{Script=Devanagari}]/u.test(w);
  for (let n = 4; n > 0; n -= 1) for (let i = 0; i + n <= parts.length; i += 1) {
    const run = parts.slice(i, i + n);
    if (!run.every(foreign)) continue;
    const heard = soundOf(run.join("")), hit = known.filter(([, s]) => s === heard);
    if (new Set(hit.map(([x]) => x.toLowerCase())).size === 1) parts.splice(i, n, hit[0][0]);
  }
  return parts.join(" ");
}
