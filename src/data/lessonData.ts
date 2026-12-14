export type Track = 'normal' | 'slow';
export type DictationMode = 'missing' | 'full' | 'progressive';
export type IconKey =
  | 'getUp'
  | 'breakfast'
  | 'school'
  | 'bed'
  | 'clock00'
  | 'clock15'
  | 'clock30'
  | 'clock45';
export type CriterionKey = 'pronunciation' | 'wordStress' | 'rhythm' | 'intonation' | 'linking';

export interface Keyword {
  word: string;
  vi: string;
  icon: IconKey;
}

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
  normalStart: number;
  normalEnd: number;
  slowStart: number;
  slowEnd: number;
  clozeWordIndices: number[];
  progressivePhrase: string;
}

export interface ShadowingStep {
  id: string;
  stepNumber: number;
  label: string;
  vi: string;
  tipEn: string;
  tipVi: string;
}

export const lessonData = {
  lessonId: 'unit2-annas-morning',
  title: "Unit 2 – Time and daily routines: Anna's morning",
  subtitleEn: 'Grade 4 English • Listening & Speaking Practice',
  subtitleVi: 'Tiếng Anh lớp 4 • Luyện nghe và nói',
  audio: {
    normal: '/assets/aistudio/unit2-normal.wav',
    slow: '/assets/aistudio/unit2-slow.wav',
    displayNames: { normal: 'unit2-normal.wav', slow: 'unit2-slow.wav' },
    maxPlays: 3,
    playbackRates: [0.75, 0.9, 1, 1.15, 1.25],
  },
  keywords: [
    { word: 'get up', vi: 'thức dậy', icon: 'getUp' },
    { word: 'have breakfast', vi: 'ăn sáng', icon: 'breakfast' },
    { word: 'go to school', vi: 'đi học', icon: 'school' },
    { word: 'go to bed', vi: 'đi ngủ', icon: 'bed' },
    { word: "o'clock", vi: 'giờ đúng', icon: 'clock00' },
    { word: 'fifteen', vi: '15 phút', icon: 'clock15' },
    { word: 'thirty', vi: '30 phút', icon: 'clock30' },
    { word: 'forty-five', vi: '45 phút', icon: 'clock45' },
  ] as Keyword[],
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
    { id: 's1', speaker: 'Minh', text: 'Hi, Anna. What time is it?', normalStart: 0, normalEnd: 2.3, slowStart: 0, slowEnd: 3, clozeWordIndices: [3], progressivePhrase: 'What time is it?' },
    { id: 's2', speaker: 'Anna', text: "Hi, Minh. It's seven thirty.", normalStart: 2.3, normalEnd: 5.4, slowStart: 3, slowEnd: 7, clozeWordIndices: [3, 4], progressivePhrase: 'seven thirty' },
    { id: 's3', speaker: 'Minh', text: 'What time do you get up?', normalStart: 5.4, normalEnd: 7.8, slowStart: 7, slowEnd: 10, clozeWordIndices: [4, 5], progressivePhrase: 'get up' },
    { id: 's4', speaker: 'Anna', text: "I get up at six o'clock.", normalStart: 7.8, normalEnd: 10.2, slowStart: 10, slowEnd: 13, clozeWordIndices: [4, 5], progressivePhrase: "at six o'clock" },
    { id: 's5', speaker: 'Minh', text: "Wow, that's early! What time do you have breakfast?", normalStart: 10.2, normalEnd: 14.8, slowStart: 13, slowEnd: 18, clozeWordIndices: [2, 7, 8], progressivePhrase: 'have breakfast' },
    { id: 's6', speaker: 'Anna', text: 'I have breakfast at six fifteen.', normalStart: 14.8, normalEnd: 18, slowStart: 18, slowEnd: 22, clozeWordIndices: [2, 4, 5], progressivePhrase: 'at six fifteen' },
    { id: 's7', speaker: 'Minh', text: 'And what time do you go to school?', normalStart: 18, normalEnd: 20.2, slowStart: 22, slowEnd: 25, clozeWordIndices: [5, 7], progressivePhrase: 'go to school' },
    { id: 's8', speaker: 'Anna', text: 'I go to school at six forty-five. What about you, Minh?', normalStart: 20.2, normalEnd: 24.4, slowStart: 25, slowEnd: 32.8, clozeWordIndices: [3, 5, 6], progressivePhrase: 'at six forty-five' },
    { id: 's9', speaker: 'Minh', text: 'I get up at six thirty. I go to school at seven fifteen.', normalStart: 24.4, normalEnd: 28.8, slowStart: 32.8, slowEnd: 40.8, clozeWordIndices: [4, 5, 11, 12], progressivePhrase: 'at six thirty' },
    { id: 's10', speaker: 'Anna', text: 'What time do you go to bed?', normalStart: 28.8, normalEnd: 30.8, slowStart: 40.8, slowEnd: 43.8, clozeWordIndices: [4, 6], progressivePhrase: 'go to bed' },
    { id: 's11', speaker: 'Minh', text: "I go to bed at nine o'clock.", normalStart: 30.8, normalEnd: 33.8, slowStart: 43.8, slowEnd: 47, clozeWordIndices: [3, 5, 6], progressivePhrase: "at nine o'clock" },
    { id: 's12', speaker: 'Anna', text: "Me too! I go to bed at nine o'clock.", normalStart: 33.8, normalEnd: 38, slowStart: 47, slowEnd: 52.5, clozeWordIndices: [0, 1, 7, 8], progressivePhrase: "at nine o'clock" },
  ] as TranscriptLine[],
  dictationSettings: {
    defaultMode: 'missing' as DictationMode,
    defaultReplayLimit: 3,
    /** 0 = unlimited */
    replayLimitOptions: [1, 2, 3, 5, 0],
    ignoreCapitalization: true,
    allowPunctuationDifferences: true,
    allowFirstLetterHints: true,
  },
  shadowingChecklist: [
    { key: 'pronunciation', label: 'Pronunciation', vi: 'Phát âm rõ ràng các từ' },
    { key: 'wordStress', label: 'Word stress', vi: 'Nhấn đúng trọng âm của từ' },
    { key: 'rhythm', label: 'Rhythm', vi: 'Nhịp điệu nói tự nhiên' },
    { key: 'intonation', label: 'Intonation', vi: 'Ngữ điệu lên xuống câu hỏi / trả lời' },
    { key: 'linking', label: 'Linking sounds', vi: 'Nối âm mượt mà giữa các từ' },
  ] as { key: CriterionKey; label: string; vi: string }[],
  shadowingSequence: [
    { id: 'listen', stepNumber: 1, label: 'Listen', vi: 'Nghe mẫu', tipEn: 'Listen carefully to the sample sentence (Normal or Slow).', tipVi: 'Nghe kỹ câu mẫu ở tốc độ bình thường hoặc chậm.' },
    { id: 'notice', stepNumber: 2, label: 'Notice', vi: 'Chú ý', tipEn: 'Notice word stress, rhythm, intonation, and linked words.', tipVi: 'Chú ý trọng âm, nhịp điệu, ngữ điệu lên xuống và chỗ nối âm.' },
    { id: 'repeat', stepNumber: 3, label: 'Repeat', vi: 'Nhắc lại', tipEn: 'Whisper or say the sentence aloud once to warm up.', tipVi: 'Nói nhẩm hoặc đọc nháp theo mẫu 1 lần cho quen miệng.' },
    { id: 'record', stepNumber: 4, label: 'Record', vi: 'Ghi âm', tipEn: 'Press Record and speak clearly with natural speed.', tipVi: 'Nhấn Record và nói rõ ràng theo nhịp điệu tự nhiên.' },
    { id: 'listenAgain', stepNumber: 5, label: 'Listen Again', vi: 'Nghe lại', tipEn: 'Play your recording and compare it with the sample audio.', tipVi: 'Nghe lại bản ghi của em và so sánh với câu mẫu.' },
    { id: 'selfAssess', stepNumber: 6, label: 'Self-assess', vi: 'Tự đánh giá', tipEn: 'Tick the checklist items you did well, then mark complete.', tipVi: 'Đánh dấu các tiêu chí em làm tốt rồi bấm Hoàn thành.' },
  ] as ShadowingStep[],
};
