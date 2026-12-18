export type Track = 'normal' | 'slow';
export type IconKey =
  | 'getUp'
  | 'breakfast'
  | 'school'
  | 'bed'
  | 'clock00'
  | 'clock15'
  | 'clock30'
  | 'clock45';

export interface Task1Question {
  question: string;
  questionVi: string;
  /** Prefix the correct option with "*". */
  options: string[];
}

export interface OrderItem {
  id: string;
  text: string;
  vi: string;
  icon: IconKey;
}

export interface TranscriptLine {
  id: string;
  speaker: 'Anna' | 'Minh';
  text: string;
  /** Vietnamese translation of the whole sentence. */
  vi: string;
  normalStart: number;
  normalEnd: number;
  slowStart: number;
  slowEnd: number;
}

export interface GlossaryEntry {
  /** Meaning in this lesson's context. */
  vi: string;
  /** Optional usage note for the student. */
  note?: string;
}

export const lessonData = {
  lessonId: 'unit2-annas-morning',
  title: "Unit 2 – Time and daily routines: Anna's morning",
  subtitleEn: 'Grade 4 English • Listening Practice',
  subtitleVi: 'Tiếng Anh lớp 4 • Luyện nghe',
  audio: {
    normal: '/assets/aistudio/unit2-normal.wav',
    slow: '/assets/aistudio/unit2-slow.wav',
    displayNames: { normal: 'unit2-normal.wav', slow: 'unit2-slow.wav' },
    playbackRates: [0.75, 0.9, 1, 1.15, 1.25],
  },
  task1: [
    { question: 'What time is it now?', questionVi: 'Bây giờ là mấy giờ?', options: ['7:15', '*7:30', '7:45'] },
    { question: 'Anna gets up at …', questionVi: 'Anna thức dậy lúc …', options: ['*6:00', '6:15', '6:30'] },
    { question: 'Anna has breakfast at …', questionVi: 'Anna ăn sáng lúc …', options: ['*6:15', '6:45', '7:15'] },
    { question: 'Anna goes to school at …', questionVi: 'Anna đi học lúc …', options: ['6:15', '*6:45', '7:15'] },
    { question: 'Minh gets up at …', questionVi: 'Minh thức dậy lúc …', options: ['6:00', '*6:30', '7:30'] },
    {
      question: "Who goes to bed at nine o'clock?",
      questionVi: 'Ai đi ngủ lúc chín giờ?',
      options: ['Anna', 'Minh', '*Anna and Minh'],
    },
  ] as Task1Question[],
  task2: {
    promptEn: "Put Anna's morning in the right order.",
    promptVi: 'Sắp xếp buổi sáng của Anna theo đúng thứ tự.',
    correctOrder: [
      { id: 'get-up', text: 'get up', vi: 'thức dậy', icon: 'getUp' },
      { id: 'have-breakfast', text: 'have breakfast', vi: 'ăn sáng', icon: 'breakfast' },
      { id: 'go-to-school', text: 'go to school', vi: 'đi học', icon: 'school' },
    ] as OrderItem[],
  },
  transcript: [
    { id: 's1', speaker: 'Minh', text: 'Hi, Anna. What time is it?', vi: 'Chào Anna. Mấy giờ rồi?', normalStart: 0, normalEnd: 2.3, slowStart: 0, slowEnd: 3 },
    { id: 's2', speaker: 'Anna', text: "Hi, Minh. It's seven thirty.", vi: 'Chào Minh. Bây giờ là bảy giờ ba mươi.', normalStart: 2.3, normalEnd: 5.4, slowStart: 3, slowEnd: 7 },
    { id: 's3', speaker: 'Minh', text: 'What time do you get up?', vi: 'Bạn thức dậy lúc mấy giờ?', normalStart: 5.4, normalEnd: 7.8, slowStart: 7, slowEnd: 10 },
    { id: 's4', speaker: 'Anna', text: "I get up at six o'clock.", vi: 'Mình thức dậy lúc sáu giờ.', normalStart: 7.8, normalEnd: 10.2, slowStart: 10, slowEnd: 13 },
    { id: 's5', speaker: 'Minh', text: "Wow, that's early! What time do you have breakfast?", vi: 'Chà, sớm thế! Bạn ăn sáng lúc mấy giờ?', normalStart: 10.2, normalEnd: 14.8, slowStart: 13, slowEnd: 18 },
    { id: 's6', speaker: 'Anna', text: 'I have breakfast at six fifteen.', vi: 'Mình ăn sáng lúc sáu giờ mười lăm.', normalStart: 14.8, normalEnd: 18, slowStart: 18, slowEnd: 22 },
    { id: 's7', speaker: 'Minh', text: 'And what time do you go to school?', vi: 'Còn bạn đi học lúc mấy giờ?', normalStart: 18, normalEnd: 20.2, slowStart: 22, slowEnd: 25 },
    { id: 's8', speaker: 'Anna', text: 'I go to school at six forty-five. What about you, Minh?', vi: 'Mình đi học lúc sáu giờ bốn mươi lăm. Còn bạn thì sao, Minh?', normalStart: 20.2, normalEnd: 24.4, slowStart: 25, slowEnd: 32.8 },
    { id: 's9', speaker: 'Minh', text: 'I get up at six thirty. I go to school at seven fifteen.', vi: 'Mình thức dậy lúc sáu giờ ba mươi. Mình đi học lúc bảy giờ mười lăm.', normalStart: 24.4, normalEnd: 28.8, slowStart: 32.8, slowEnd: 40.8 },
    { id: 's10', speaker: 'Anna', text: 'What time do you go to bed?', vi: 'Bạn đi ngủ lúc mấy giờ?', normalStart: 28.8, normalEnd: 30.8, slowStart: 40.8, slowEnd: 43.8 },
    { id: 's11', speaker: 'Minh', text: "I go to bed at nine o'clock.", vi: 'Mình đi ngủ lúc chín giờ.', normalStart: 30.8, normalEnd: 33.8, slowStart: 43.8, slowEnd: 47 },
    { id: 's12', speaker: 'Anna', text: "Me too! I go to bed at nine o'clock.", vi: 'Mình cũng vậy! Mình đi ngủ lúc chín giờ.', normalStart: 33.8, normalEnd: 38, slowStart: 47, slowEnd: 52.5 },
  ] as TranscriptLine[],
  /**
   * Word / phrase meanings for the transcript analysis step.
   * Keys are lowercase. A key with spaces is a phrase: matching words in the
   * transcript are grouped into one clickable unit (longest match wins).
   */
  glossary: {
    // ---- phrases ----
    'what time is it': { vi: 'Mấy giờ rồi?', note: 'Câu hỏi giờ quen thuộc. Trả lời: It\'s + giờ.' },
    'what time': { vi: 'mấy giờ', note: 'What time do you …? = Bạn … lúc mấy giờ?' },
    'get up': { vi: 'thức dậy', note: 'get up at + giờ = thức dậy lúc …' },
    'have breakfast': { vi: 'ăn sáng', note: 'Tương tự: have lunch (ăn trưa), have dinner (ăn tối).' },
    'go to school': { vi: 'đi học' },
    'go to bed': { vi: 'đi ngủ' },
    'what about you': { vi: 'Còn bạn thì sao?', note: 'Dùng để hỏi lại người kia đúng câu hỏi mình vừa trả lời.' },
    'me too': { vi: 'Mình cũng vậy!', note: 'Dùng khi mình giống người vừa nói.' },
    'seven thirty': { vi: '7 giờ 30 (7:30)', note: 'Nói giờ: số giờ + số phút.' },
    "six o'clock": { vi: '6 giờ đúng (6:00)' },
    'six fifteen': { vi: '6 giờ 15 (6:15)' },
    'six forty-five': { vi: '6 giờ 45 (6:45)' },
    'six thirty': { vi: '6 giờ 30 (6:30)' },
    'seven fifteen': { vi: '7 giờ 15 (7:15)' },
    "nine o'clock": { vi: '9 giờ đúng (9:00)' },
    // ---- single words ----
    hi: { vi: 'xin chào', note: 'Cách chào thân mật với bạn bè.' },
    anna: { vi: 'Anna (tên bạn nữ)' },
    minh: { vi: 'Minh (tên bạn nam)' },
    what: { vi: 'gì, cái gì' },
    time: { vi: 'thời gian, giờ' },
    is: { vi: 'là', note: 'Dùng với he / she / it.' },
    it: { vi: 'nó', note: 'Khi hỏi hoặc nói giờ, "it" không cần dịch.' },
    "it's": { vi: 'bây giờ là …', note: "It's = It is. It's + giờ = Bây giờ là … giờ." },
    do: { vi: '(trợ động từ để hỏi)', note: 'Không dịch. What time do you …? = Bạn … lúc mấy giờ?' },
    you: { vi: 'bạn' },
    i: { vi: 'mình, tôi', note: 'Luôn viết hoa chữ "I".' },
    get: { vi: 'lấy, có được', note: 'Trong bài: get up = thức dậy.' },
    up: { vi: 'lên' },
    at: { vi: 'lúc (trước giờ)', note: 'at + giờ: at six o\'clock = lúc 6 giờ.' },
    wow: { vi: 'chà, ồ!', note: 'Thốt lên khi ngạc nhiên.' },
    "that's": { vi: 'thế là, như vậy là', note: "That's = That is. That's early! = Sớm thế!" },
    early: { vi: 'sớm', note: 'Trái nghĩa: late (muộn).' },
    have: { vi: 'có; ăn (bữa ăn)', note: 'Trong bài: have breakfast = ăn sáng.' },
    breakfast: { vi: 'bữa sáng' },
    and: { vi: 'và; còn', note: 'Đứng đầu câu hỏi, "And …?" nghĩa là "Còn …?"' },
    go: { vi: 'đi' },
    to: { vi: 'đến, tới' },
    school: { vi: 'trường học' },
    bed: { vi: 'cái giường' },
    about: { vi: 'về' },
    me: { vi: 'mình, tôi' },
    too: { vi: 'cũng' },
    six: { vi: 'sáu (6)' },
    seven: { vi: 'bảy (7)' },
    nine: { vi: 'chín (9)' },
    fifteen: { vi: 'mười lăm (15)' },
    thirty: { vi: 'ba mươi (30)' },
    'forty-five': { vi: 'bốn mươi lăm (45)' },
    "o'clock": { vi: 'giờ đúng', note: "Chỉ dùng cho giờ chẵn: nine o'clock = 9:00." },
  } as Record<string, GlossaryEntry>,
};
