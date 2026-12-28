/** Dialogue. `t` is shown in the bubble, `h` (Devanagari) is what a Hindi TTS voice reads. */
export interface Line { t: string; h: string }
const L = (t: string, h: string): Line => ({ t, h })
export const LINES = {
  chaiwala: [L('Bhai pehle chai ke paise de!', 'भाई पहले चाय के पैसे दे!'), L('Cutting maar ke bhaag le!', 'कटिंग मार के भाग ले!'), L('Chai garam, chor naram!', 'चाय गरम, चोर नरम!')],
  uncle: [L('Hamare zamaane mein aise chor nahi hote the!', 'हमारे ज़माने में ऐसे चोर नहीं होते थे!'), L('Beta, engineering kyun nahi ki?', 'बेटा, इंजीनियरिंग क्यों नहीं की?'), L('Log kya kahenge!', 'लोग क्या कहेंगे!')],
  aunty: [L('Arre pakdo! Chor hai!', 'अरे पकड़ो! चोर है!'), L('Haaye! Mera cooker!', 'हाय! मेरा कुकर!'), L('Belan se maarungi!', 'बेलन से मारूँगी!')],
  kid: [L('Out hai bhai!', 'आउट है भाई!'), L('Ball de do uncle!', 'बॉल दे दो अंकल!'), L('Meri batting hai!', 'मेरी बैटिंग है!')],
  shopkeeper: [L('Meri dukaan ke saamne kya kar raha hai?', 'मेरी दुकान के सामने क्या कर रहा है?'), L('Udhaar band hai!', 'उधार बंद है!'), L('Chhutta nahi hai!', 'छुट्टा नहीं है!')],
  auto: [L('Side de bhai!', 'साइड दे भाई!'), L('Meter se nahi jaunga!', 'मीटर से नहीं जाऊँगा!')],
  watchman: [L('Main sab dekh raha hoon!', 'मैं सब देख रहा हूँ!'), L('Kaun hai wahan?', 'कौन है वहाँ?'), L('Bas aankh band ki thi...', 'बस आँख बंद की थी...')],
  walker: [L('Dekh ke bhai!', 'देख के भाई!'), L('Pagal hai kya?', 'पागल है क्या?'), L('Reel bana raha hai kya?', 'रील बना रहा है क्या?')],
  baraati: [L('Naagin dance aata hai?', 'नागिन डांस आता है?'), L('Aaj mere yaar ki shaadi hai!', 'आज मेरे यार की शादी है!'), L('DJ waale, volume badha!', 'डीजे वाले, वॉल्यूम बढ़ा!')],
  point: [L('Udhar gaya! Udhar!', 'उधर गया! उधर!'), L('Abhi yahin se bhaaga!', 'अभी यहीं से भागा!'), L('Us taraf, saab!', 'उस तरफ़, साब!')],
  spot: [L('Oye! Ruk jaa!', 'ओए! रुक जा!'), L('Wahi hai! Pakdo!', 'वही है! पकड़ो!'), L('Control, chor dikh gaya!', 'कंट्रोल, चोर दिख गया!')],
  lost: [L('Kahan gaya yeh?', 'कहाँ गया यह?'), L('Abhi toh yahin tha...', 'अभी तो यहीं था...'), L('Bhoot tha kya?', 'भूत था क्या?')],
  tired: [L('Ruk... saans... phool gayi!', 'रुक... साँस... फूल गई!'), L('Kal se gym pakka!', 'कल से जिम पक्का!')],
  samosa: [L('Samosa?! Ek minute...', 'समोसा?! एक मिनट...'), L('Duty baad mein, samosa pehle!', 'ड्यूटी बाद में, समोसा पहले!')],
  smoke: [L('Khaansi! Aankh jal gayi!', 'खाँसी! आँख जल गई!')],
  check: [L('Is dabbe mein kaun hai?', 'इस डब्बे में कौन है?')],
  thief: [L('Pakad sake toh pakad le!', 'पकड़ सके तो पकड़ ले!'), L('Tata! Bye bye!', 'टाटा! बाय बाय!'), L('Sabka maal, apna kamaal!', 'सबका माल, अपना कमाल!')],
  slip: [L('Phisal gaya re!', 'फिसल गया रे!'), L('Tel laga ke aaya hoon!', 'तेल लगा के आया हूँ!')],
  caught: [L('Sorry saab, galti ho gayi!', 'सॉरी साब, गलती हो गई!'), L('Mummy ko mat batana!', 'मम्मी को मत बताना!')],
  arrest: [L('Kanoon ke haath lambe hain!', 'कानून के हाथ लंबे हैं!')],
  dog: [L('Bhow! Bhow bhow!', '')],
  cow: [L('Mooo...', '')],
} satisfies Record<string, Line[]>
export type LineKey = keyof typeof LINES
