import { APP_NAME } from '../../../config/limits.ts';

export type Lang = 'en' | 'hi' | 'ne';

export interface SuggestionItem {
  label: string;
  prompt: string;
}

export interface Translations {
  tagline: string;
  tapToStart: string;
  skip: string;
  menuLabel: string;
  newChat: string;
  searchChats: string;
  noChatsYet: string;
  noMatchingChats: string;
  chatActions: string;
  rename: string;
  delete: string;
  renameChat: string;
  renamePlaceholder: string;
  save: string;
  cancel: string;
  settings: string;
  messagesLeftToday: string;
  emptyHeadline: string;
  suggestions: SuggestionItem[];
  installApp: string;
  iosInstallHint: string;
  dismiss: string;
  composerPlaceholder: string;
  send: string;
  stop: string;
  disclaimer: string;
  copy: string;
  copied: string;
  regenerate: string;
  copyCode: string;
  scrollToBottom: string;
  mode_chat: string;
  mode_homework: string;
  mode_classwork: string;
  mode_image: string;
  mode_video: string;
  mode_animate: string;
  mode_tasks: string;
  voiceCallLabel: string;
  buildModeComingSoon: string;
  classworkNewChatToast: string;
  classworkEmptyHeadline: string;
  classworkSuggestions: SuggestionItem[];
  toolsLabel: string;
  settingsTitle: string;
  close: string;
  language: string;
  langNameEn: string;
  langNameHi: string;
  langNameNe: string;
  greetingVoice: string;
  greetingVoiceDesc: string;
  theme: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  accentLabel: string;
  accentNames: {
    ocean: string;
    emerald: string;
    violet: string;
    amber: string;
    rose: string;
  };
  todaysUsage: string;
  usageFormat: string;
  clearAllData: string;
  clearConfirmTitle: string;
  clearConfirmDesc: string;
  confirmClear: string;
  dataCleared: string;
  offlineNotice: string;
  offlineSendBlocked: string;
  updateAvailable: string;
  networkError: string;
  inputTooLong: string;
  toggleSidebar: string;
  you: string;
  assistant: string;
  attachPhotosVideos: string;
  attachPhotosVideosDesc: string;
  attachFiles: string;
  attachFilesDesc: string;
  webSearchToggle: string;
  connectorsAndSkills: string;
  connectorsTab: string;
  skillsTab: string;
  searchConnectorsPlaceholder: string;
  catAll: string;
  catConnected: string;
  catSearch: string;
  catKnowledge: string;
  catDeveloper: string;
  catProductivity: string;
  connectBtn: string;
  disconnectBtn: string;
  connectedBadge: string;
  verifyAndConnect: string;
  verifying: string;
  activeCount: string;
  noConnectorsMatch: string;
  usingTool: string;
  soundEffects: string;
  soundEffectsDesc: string;
  sourcesLabel: string;
  listenMessage: string;
  stopAudio: string;
  voiceInputStart: string;
  voiceInputStop: string;
  voiceInputUnsupported: string;
  connectorVerifiedToast: string;
  liveCamera: string;
  liveCameraDesc: string;
  liveScreen: string;
  liveScreenDesc: string;
  liveCameraActive: string;
  liveScreenActive: string;
  analyzeNow: string;
  flipCamera: string;
  stopLive: string;
  voiceReplyOn: string;
  liveCameraBlocked: string;
  liveScreenBlocked: string;
  liveUnsupported: string;
  newsRegion: string;
  newsRegionNepal: string;
  newsRegionIndia: string;
  newsRegionWorld: string;
  effectsLabel: string;
  effectsFull: string;
  effectsLight: string;
  effectsOff: string;
  smoothModeOn: string;
  homeworkGroup: string;
  homeworkPill: string;
  homeworkModeBanner: string;
  homeworkNewChatToast: string;
  homeworkFullStyle: string;
  homeworkHintLabel: string;
  homeworkHintFirst: string;
  homeworkClassLevel: string;
  homeworkLevel58: string;
  homeworkLevel910: string;
  homeworkLevel1112: string;
  homeworkLevelCollege: string;
  homeworkAnswerStyle: string;
  homeworkEmptyHeadline: string;
  homeworkAnswerLabel: string;
  switchToChat: string;
  homeworkSubjects: {
    math: string;
    science: string;
    english: string;
    hindi: string;
    nepali: string;
    social: string;
    computer: string;
    other: string;
  };
  homeworkSuggestions: SuggestionItem[];
  imagePill: string;
  imageModeBanner: string;
  imageNewChatToast: string;
  imageEmptyHeadline: string;
  imageSuggestions: SuggestionItem[];
  imageStyles: {
    photo: string;
    cartoon: string;
    watercolor: string;
    diagram: string;
  };
  imageDrawing: string;
  imageMadeWithAi: string;
  imageMadeWithPuter: string;
  imageMadeWithSvg: string;
  imageFallbackToast: string;
  imageDownloadBtn: string;
  imageMakeAnother: string;
  imageUseAsVideoStart: string;
  imageVideoStartSaved: string;
  imageRecentGallery: string;
  imageCopyPromptBtn: string;
  imagePromptCopied: string;
  imageRegenerateBtn: string;
  imageVariationBtn: string;
  imagePreviewOpen: string;
  imagePreviewClose: string;
  imageStopBtn: string;
  imageMissingLocal: string;
  imagePromptTooLong: string;
  imagesLeftToday: string;
  imagesUsageFormat: string;
  imagesTodayFormat: string;
  imageDailyLimitReached: string;
  imageCreditsFinished: string;
  imageUpgradeBtn: string;
  showFullPrompt: string;
  showFullPromptDesc: string;
  imageFullPromptLabel: string;
  videoPill: string;
  videoNewChatToast: string;
  animatePill: string;
  tasksPill: string;
  tasksNewChatToast: string;
  animateEmptyHeadline: string;
  animateImprovesNote: string;
  animateNewChatToast: string;
  animateSuggestions: string[];
  videoEmptyHeadline: string;
  videoSuggestions: SuggestionItem[];
  videoLooks: {
    realistic: string;
    '3d': string;
    cartoon: string;
    educational: string;
  };
  videoQualityFast: string;
  videoQualityBest: string;
  videoTodayFormat: string;
  videoDailyLimitReached: string;
  accountSection: string;
  signInGoogle: string;
  signingIn: string;
  signOut: string;
  cloudSyncActive: string;
  cloudSyncGuest: string;
  signInError: string;
}

const EN: Translations = {
  tagline: 'Your calm everyday AI companion',
  tapToStart: 'Tap to start',
  skip: 'Skip',
  menuLabel: 'Open menu',
  newChat: 'New chat',
  searchChats: 'Search chats',
  noChatsYet: 'No conversations yet',
  noMatchingChats: 'No matching chats',
  chatActions: 'Chat options',
  rename: 'Rename',
  delete: 'Delete',
  renameChat: 'Rename chat',
  renamePlaceholder: 'Chat title',
  save: 'Save',
  cancel: 'Cancel',
  settings: 'Settings',
  messagesLeftToday: 'Messages left today: {count}',
  emptyHeadline: 'How can I help you today?',
  suggestions: [
    {
      label: 'Explain a topic simply',
      prompt: 'Explain how solar panels generate electricity in simple everyday terms.',
    },
    {
      label: 'Write a polite message',
      prompt: 'Help me write a short, polite message asking for a meeting reschedule tomorrow.',
    },
    {
      label: 'Plan a quick meal',
      prompt: 'Suggest 3 quick, healthy vegetarian meals I can cook in 20 minutes.',
    },
    {
      label: 'Practice English or coding',
      prompt: 'Give me a beginner-friendly Python function example with a brief explanation.',
    },
    {
      label: "Today's top news",
      prompt: "Today's top news",
    },
  ],
  installApp: 'Install app / Add to Home Screen',
  iosInstallHint: 'Tap Share, then Add to Home Screen',
  dismiss: 'Dismiss',
  composerPlaceholder: `Message ${APP_NAME}...`,
  send: 'Send message',
  stop: 'Stop generating',
  disclaimer: 'AI can make mistakes. Check important info.',
  copy: 'Copy reply',
  copied: 'Copied to clipboard',
  regenerate: 'Regenerate reply',
  copyCode: 'Copy code',
  scrollToBottom: 'Scroll to bottom',
  mode_chat: 'Chat',
  mode_homework: 'Homework',
  mode_classwork: 'Classwork',
  mode_image: 'Image',
  mode_video: 'Video',
  mode_animate: 'Animate',
  mode_tasks: 'Tasks',
  voiceCallLabel: 'Voice Call',
  buildModeComingSoon: 'Build Mode – Coming Soon',
  classworkNewChatToast: 'New classwork chat started',
  classworkEmptyHeadline: 'What are we learning in class today?',
  classworkSuggestions: [
    {
      label: 'Make crisp notebook notes on Ohm’s Law',
      prompt: 'Make crisp, exam-ready notebook notes on Ohm’s Law with formula and example.',
    },
    {
      label: 'Summarize the French Revolution in 5 points',
      prompt: 'Summarize the main causes and effects of the French Revolution in 5 clear points.',
    },
    {
      label: 'Quick practice questions on linear equations',
      prompt: 'Give me 3 classroom practice questions on linear equations with answers.',
    },
  ],
  toolsLabel: 'Modes & tools',
  settingsTitle: 'Settings',
  close: 'Close',
  language: 'Language',
  langNameEn: 'English',
  langNameHi: 'हिन्दी',
  langNameNe: 'नेपाली',
  greetingVoice: 'Greeting voice',
  greetingVoiceDesc: 'Speak a short welcome when opening the app',
  theme: 'Appearance',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  accentLabel: 'Accent color',
  accentNames: {
    ocean: 'Ocean',
    emerald: 'Emerald',
    violet: 'Violet',
    amber: 'Amber',
    rose: 'Rose',
  },
  todaysUsage: "Today's usage",
  usageFormat: '{used} of {limit} daily messages used',
  clearAllData: 'Clear all data',
  clearConfirmTitle: 'Delete all saved chats?',
  clearConfirmDesc: 'This removes every conversation and preference stored on this device.',
  confirmClear: 'Yes, clear everything',
  dataCleared: 'All local data cleared',
  offlineNotice: 'Offline — saved chats remain readable',
  offlineSendBlocked: 'You are offline. Reconnect to send a new message.',
  updateAvailable: 'Update available, tap to refresh',
  networkError: `Unable to reach ${APP_NAME} right now. Please try again.`,
  inputTooLong: 'Message is too long. Please shorten it under {max} characters.',
  toggleSidebar: 'Toggle sidebar',
  you: 'You',
  assistant: APP_NAME,
  attachPhotosVideos: 'Photos & Videos',
  attachPhotosVideosDesc: 'Upload multiple images or clips from gallery',
  attachFiles: 'Files & PDFs',
  attachFilesDesc: 'Documents, PDFs, code, CSV or text',
  webSearchToggle: 'Web Search',
  connectorsAndSkills: 'Connectors & Skills',
  connectorsTab: 'Connectors',
  skillsTab: 'Skills',
  searchConnectorsPlaceholder: 'Search connectors & skills...',
  catAll: 'All',
  catConnected: 'Connected',
  catSearch: 'Search',
  catKnowledge: 'Knowledge',
  catDeveloper: 'Developer',
  catProductivity: 'Workspace',
  connectBtn: 'Connect',
  disconnectBtn: 'Disconnect',
  connectedBadge: 'Connected',
  verifyAndConnect: 'Verify & Connect',
  verifying: 'Verifying...',
  activeCount: '{count} active',
  noConnectorsMatch: 'No matching connectors or skills found.',
  usingTool: 'Using {tool}...',
  soundEffects: 'Sound effects',
  soundEffectsDesc: 'Obsidian glass chimes on startup and replies',
  sourcesLabel: 'Sources',
  listenMessage: 'Listen',
  stopAudio: 'Stop audio',
  voiceInputStart: 'Voice input',
  voiceInputStop: 'Stop listening',
  voiceInputUnsupported: 'Voice dictation is not supported in this browser.',
  connectorVerifiedToast: '{name} connected successfully',
  liveCamera: 'Live Camera',
  liveCameraDesc: 'Show objects or scenes to AUREX in real time',
  liveScreen: 'Live Screen Share',
  liveScreenDesc: 'Share your screen or code for live guidance',
  liveCameraActive: 'Live Camera',
  liveScreenActive: 'Live Screen',
  analyzeNow: 'Ask on frame',
  flipCamera: 'Flip camera',
  stopLive: 'Stop sharing',
  voiceReplyOn: 'Voice reply',
  liveCameraBlocked:
    'Camera access is blocked. Enable camera permission in your browser and try again from the + menu.',
  liveScreenBlocked:
    'Screen sharing was cancelled or blocked. Pick Live Screen Share from the + menu to start.',
  liveUnsupported: 'Live camera or screen capture is not supported in this browser.',
  newsRegion: 'News region',
  newsRegionNepal: 'Nepal',
  newsRegionIndia: 'India',
  newsRegionWorld: 'World',
  effectsLabel: 'Effects',
  effectsFull: 'Full',
  effectsLight: 'Light',
  effectsOff: 'Off',
  smoothModeOn: 'Smooth mode on',
  homeworkGroup: 'Homework',
  homeworkPill: 'Homework',
  homeworkModeBanner: 'Homework mode',
  homeworkNewChatToast: 'New homework chat started',
  homeworkFullStyle: 'Full solution',
  homeworkHintLabel: 'Hint',
  homeworkHintFirst: 'Hint first',
  homeworkClassLevel: 'Class level',
  homeworkLevel58: 'Class 5–8',
  homeworkLevel910: 'Class 9–10',
  homeworkLevel1112: 'Class 11–12',
  homeworkLevelCollege: 'College',
  homeworkAnswerStyle: 'Answer style',
  homeworkEmptyHeadline: 'What are we solving today?',
  homeworkAnswerLabel: 'Answer',
  switchToChat: 'Switch to Chat',
  homeworkSubjects: {
    math: 'Math',
    science: 'Science',
    english: 'English',
    hindi: 'Hindi',
    nepali: 'Nepali',
    social: 'Social Studies',
    computer: 'Computer',
    other: 'Other',
  },
  homeworkSuggestions: [
    {
      label: 'Solve 2x + 5 = 17 step by step',
      prompt: 'Solve 2x + 5 = 17 step by step',
    },
    {
      label: 'Explain photosynthesis for Class 8',
      prompt: 'Explain photosynthesis for Class 8',
    },
    {
      label: "Newton's second law with an example",
      prompt: "Explain Newton's second law with an example",
    },
  ],
  imagePill: 'Image',
  imageModeBanner: 'Image mode',
  imageNewChatToast: 'New image chat started',
  imageEmptyHeadline: 'What should I draw?',
  imageSuggestions: [
    {
      label: 'A real photo of a volcano erupting at night',
      prompt: 'A real photo of a volcano erupting at night',
    },
    {
      label: 'A realistic photo of a school science lab',
      prompt: 'A realistic photo of a school science lab',
    },
    {
      label: 'A photo of the Himalayas at sunrise',
      prompt: 'A photo of the Himalayas at sunrise',
    },
    {
      label: 'A close-up photo of a green leaf with morning dew',
      prompt: 'A close-up photo of a green leaf with morning dew',
    },
  ],
  imageStyles: {
    photo: 'Photo',
    cartoon: '2D cartoon',
    watercolor: 'Watercolor',
    diagram: 'Clean diagram',
  },
  imageDrawing: 'Creating image...',
  imageMadeWithAi: 'Made with: AI image',
  imageMadeWithPuter: 'Made with: AI image',
  imageMadeWithSvg: 'Made with: vector drawing',
  imageFallbackToast: 'AI image is not available right now, so I drew it as a vector illustration.',
  imageDownloadBtn: 'Download',
  imageMakeAnother: 'Make another',
  imageUseAsVideoStart: 'Use as video start',
  imageVideoStartSaved: 'Saved as video start frame.',
  imageRecentGallery: 'Recent images',
  imageCopyPromptBtn: 'Copy prompt',
  imagePromptCopied: 'Prompt copied',
  imageRegenerateBtn: 'Make another',
  imageVariationBtn: 'Variation',
  imagePreviewOpen: 'Open full-screen viewer',
  imagePreviewClose: 'Close viewer',
  imageStopBtn: 'Stop',
  imageMissingLocal: 'Saved image is only available on the device where it was created.',
  imagePromptTooLong: 'Image prompt is too long. Please keep it under {max} characters.',
  imagesLeftToday: 'Images left today',
  imagesUsageFormat: '{used} of {limit} daily images used',
  imagesTodayFormat: 'Images today: {used} of {limit}',
  imageDailyLimitReached: "You used today's images. Come back tomorrow.",
  imageCreditsFinished: 'Your free creation credits are finished for now.',
  imageUpgradeBtn: 'Upgrade',
  showFullPrompt: 'Show full prompt',
  showFullPromptDesc: 'Display the expanded prompt sent for image creation',
  imageFullPromptLabel: 'Full prompt',
  videoPill: 'Video',
  videoNewChatToast: 'New video chat started',
  animatePill: 'Animate',
  animateEmptyHeadline: 'What should we animate today?',
  animateImprovesNote: 'AUREX improves its styles over time',
  animateNewChatToast: 'New animate chat started',
  tasksPill: 'Tasks',
  tasksNewChatToast: 'Tasks mode ready',
  animateSuggestions: [
    'How photosynthesis makes food',
    'How the water cycle works',
    'Why seasons change on Earth',
  ],
  videoEmptyHeadline: 'What should we make today?',
  videoSuggestions: [
    {
      label: 'How a volcano erupts, explained simply',
      prompt: 'How a volcano erupts, explained simply',
    },
    {
      label: 'A day in the life of a honey bee',
      prompt: 'A day in the life of a honey bee',
    },
    {
      label: 'The water cycle as a short film',
      prompt: 'The water cycle as a short film',
    },
  ],
  videoLooks: {
    realistic: 'Realistic',
    '3d': '3D',
    cartoon: '2D cartoon',
    educational: 'Educational',
  },
  videoQualityFast: 'Fast',
  videoQualityBest: 'Best',
  videoTodayFormat: 'Video today: {used} of {limit}',
  videoDailyLimitReached: "Today's video is done. Come back tomorrow.",
  accountSection: 'Account & Cloud Sync',
  signInGoogle: 'Sign in with Google',
  signingIn: 'Signing in...',
  signOut: 'Sign out',
  cloudSyncActive: 'Synced to Firebase',
  cloudSyncGuest: 'Sign in to sync chats and settings across devices',
  signInError: 'Could not complete Google sign-in. Please try again.',
};

const HI: Translations = {
  tagline: 'आपका सरल दैनिक AI साथी',
  tapToStart: 'शुरू करने के लिए टैप करें',
  skip: 'छोड़ें',
  menuLabel: 'मेनू खोलें',
  newChat: 'नई चैट',
  searchChats: 'चैट खोजें',
  noChatsYet: 'अभी कोई बातचीत नहीं है',
  noMatchingChats: 'कोई मिलती-जुलती चैट नहीं मिली',
  chatActions: 'चैट विकल्प',
  rename: 'नाम बदलें',
  delete: 'हटाएं',
  renameChat: 'चैट का नाम बदलें',
  renamePlaceholder: 'चैट का शीर्षक',
  save: 'सहेजें',
  cancel: 'रद्द करें',
  settings: 'सेटिंग्स',
  messagesLeftToday: 'आज बचे संदेश: {count}',
  emptyHeadline: 'आज मैं आपकी क्या मदद कर सकता हूँ?',
  suggestions: [
    {
      label: 'किसी विषय को सरल शब्दों में समझें',
      prompt: 'सरल शब्दों में समझाइए कि सोलर पैनल बिजली कैसे बनाते हैं।',
    },
    {
      label: 'एक विनम्र संदेश लिखें',
      prompt: 'कल की मीटिंग का समय बदलने के लिए एक छोटा और विनम्र संदेश लिखने में मदद करें।',
    },
    {
      label: 'झटपट भोजन की योजना बनाएं',
      prompt: '20 मिनट में बनने वाले 3 आसान और पौष्टिक शाकाहारी भोजन के सुझाव दें।',
    },
    {
      label: 'कोडिङ या भाषा का अभ्यास करें',
      prompt: 'शुरुआती लोगों के लिए एक आसान Python फ़ंक्शन का उदाहरण और उसका विवरण दें।',
    },
    {
      label: 'आज की ताज़ा खबरें',
      prompt: 'आज की ताज़ा खबरें बताओ',
    },
  ],
  installApp: 'ऐप इंस्टॉल करें / होम स्क्रीन पर जोड़ें',
  iosInstallHint: 'Share दबाएं, फिर Add to Home Screen चुनें',
  dismiss: 'बंद करें',
  composerPlaceholder: `${APP_NAME} को संदेश लिखें...`,
  send: 'संदेश भेजें',
  stop: 'रोकें',
  disclaimer: 'AI से गलतियाँ हो सकती हैं। महत्वपूर्ण जानकारी जांच लें।',
  copy: 'उत्तर कॉपी करें',
  copied: 'क्लिपबोर्ड पर कॉपी हो गया',
  regenerate: 'फिर से उत्तर बनाएं',
  copyCode: 'कोड कॉपी करें',
  scrollToBottom: 'नीचे स्क्रॉल करें',
  mode_chat: 'चैट',
  mode_homework: 'होमवर्क',
  mode_classwork: 'क्लासवर्क',
  mode_image: 'इमेज',
  mode_video: 'वीडियो',
  mode_animate: 'एनिमेट',
  mode_tasks: 'टास्क्स',
  voiceCallLabel: 'वॉइस कॉल',
  buildModeComingSoon: 'Build Mode – Coming Soon',
  classworkNewChatToast: 'नई क्लासवर्क चैट शुरू हुई',
  classworkEmptyHeadline: 'आज कक्षा में क्या सीख रहे हैं?',
  classworkSuggestions: [
    {
      label: 'ओम के नियम के साफ़ नोट्स बनाओ',
      prompt: 'ओम के नियम (Ohm’s Law) पर सूत्र और उदाहरण सहित साफ़ नोट्स बनाइए।',
    },
    {
      label: 'फ्रांसीसी क्रांति का 5 बिंदुओं में सार',
      prompt: 'फ्रांसीसी क्रांति के मुख्य कारण और परिणाम 5 सरल बिंदुओं में बताइए।',
    },
    {
      label: 'रैखिक समीकरण के अभ्यास प्रश्न',
      prompt: 'रैखिक समीकरण पर 3 आसान क्लास प्रैक्टिस प्रश्न और उत्तर दें।',
    },
  ],
  toolsLabel: 'मोड और टूल',
  settingsTitle: 'सेटिंग्स',
  close: 'बंद करें',
  language: 'भाषा',
  langNameEn: 'English',
  langNameHi: 'हिन्दी',
  langNameNe: 'नेपाली',
  greetingVoice: 'स्वागत आवाज़',
  greetingVoiceDesc: 'ऐप खोलने पर छोटा स्वागत संदेश बोलें',
  theme: 'थीम',
  themeSystem: 'सिस्टम',
  themeLight: 'लाइट',
  themeDark: 'डार्क',
  accentLabel: 'थीम रंग',
  accentNames: {
    ocean: 'समुद्री नीला',
    emerald: 'पन्ना हरा',
    violet: 'बैंगनी',
    amber: 'अंबर',
    rose: 'गुलाबी',
  },
  todaysUsage: 'आज का उपयोग',
  usageFormat: 'आज {limit} में से {used} संदेश उपयोग हुए',
  clearAllData: 'सारा डेटा मिटाएं',
  clearConfirmTitle: 'सभी सहेजी गई चैट हटाएं?',
  clearConfirmDesc: 'इससे इस डिवाइस पर सहेजी गई सभी बातचीत और सेटिंग्स हट जाएंगी।',
  confirmClear: 'हाँ, सब मिटाएं',
  dataCleared: 'सारा स्थानीय डेटा मिटा दिया गया',
  offlineNotice: 'ऑफ़लाइन — सहेजी गई चैट पढ़ी जा सकती हैं',
  offlineSendBlocked: 'आप ऑफ़लाइन हैं। नया संदेश भेजने के लिए इंटरनेट से जुड़ें।',
  updateAvailable: 'नया अपडेट उपलब्ध है, रीफ़्रेश करने के लिए टैप करें',
  networkError: `अभी ${APP_NAME} से संपर्क नहीं हो सका। कृपया फिर प्रयास करें।`,
  inputTooLong: 'संदेश बहुत लंबा है। कृपया इसे {max} अक्षरों से कम रखें।',
  toggleSidebar: 'साइडबार बदलें',
  you: 'आप',
  assistant: APP_NAME,
  attachPhotosVideos: 'फ़ोटो और वीडियो',
  attachPhotosVideosDesc: 'गैलरी से एक साथ कई फ़ोटो या वीडियो चुनें',
  attachFiles: 'फ़ाइलें और PDF',
  attachFilesDesc: 'दस्तावेज़, PDF, कोड, CSV या टेक्स्ट',
  webSearchToggle: 'वेब खोज',
  connectorsAndSkills: 'कनेक्टर्स और स्किल्स',
  connectorsTab: 'कनेक्टर्स',
  skillsTab: 'स्किल्स',
  searchConnectorsPlaceholder: 'कनेक्टर्स और स्किल्स खोजें...',
  catAll: 'सभी',
  catConnected: 'जुड़े हुए',
  catSearch: 'खोज',
  catKnowledge: 'ज्ञान',
  catDeveloper: 'डेवलपर',
  catProductivity: 'वर्कस्पेस',
  connectBtn: 'जोड़ें',
  disconnectBtn: 'हटाएं',
  connectedBadge: 'जुड़ा हुआ',
  verifyAndConnect: 'जांचें और जोड़ें',
  verifying: 'जांच हो रही है...',
  activeCount: '{count} सक्रिय',
  noConnectorsMatch: 'कोई मिलता-जुलता कनेक्टर या स्किल नहीं मिला।',
  usingTool: '{tool} उपयोग हो रहा है...',
  soundEffects: 'साउंड इफ़ेक्ट्स',
  soundEffectsDesc: 'शुरू करने और जवाब मिलने पर हल्की ग्लास ध्वनि',
  sourcesLabel: 'स्रोत',
  listenMessage: 'सुनें',
  stopAudio: 'ऑडियो रोकें',
  voiceInputStart: 'वॉयस इनपुट',
  voiceInputStop: 'सुनना बंद करें',
  voiceInputUnsupported: 'इस ब्राउज़र में वॉयस टाइपिंग समर्थित नहीं है।',
  connectorVerifiedToast: '{name} सफलतापूर्वक जुड़ गया',
  liveCamera: 'लाइव कैमरा',
  liveCameraDesc: 'लाइव कैमरे से चीज़ें दिखाकर तुरंत मदद लें',
  liveScreen: 'लाइव स्क्रीन शेयर',
  liveScreenDesc: 'अपनी स्क्रीन या कोड शेयर करके लाइव सहायता लें',
  liveCameraActive: 'लाइव कैमरा चालू',
  liveScreenActive: 'लाइव स्क्रीन चालू',
  analyzeNow: 'अभी जांचें',
  flipCamera: 'कैमरा बदलें',
  stopLive: 'शेयरिंग बंद करें',
  voiceReplyOn: 'आवाज़ उत्तर',
  liveCameraBlocked:
    'कैमरा अनुमति अवरुद्ध है। ब्राउज़र में कैमरा अनुमति चालू करें और + मेनू से फिर प्रयास करें।',
  liveScreenBlocked:
    'स्क्रीन शेयर रद्द या अवरुद्ध हो गया। शुरू करने के लिए + मेनू से लाइव स्क्रीन शेयर चुनें।',
  liveUnsupported: 'इस ब्राउज़र में लाइव कैमरा या स्क्रीन कैप्चर समर्थित नहीं है।',
  newsRegion: 'समाचार क्षेत्र',
  newsRegionNepal: 'नेपाल',
  newsRegionIndia: 'भारत',
  newsRegionWorld: 'विश्व',
  effectsLabel: 'इफ़ेक्ट्स',
  effectsFull: 'पूर्ण',
  effectsLight: 'हल्का',
  effectsOff: 'बंद',
  smoothModeOn: 'स्मूथ मोड चालू',
  homeworkGroup: 'होमवर्क',
  homeworkPill: 'होमवर्क',
  homeworkModeBanner: 'होमवर्क मोड',
  homeworkNewChatToast: 'नई होमवर्क चैट शुरू हुई',
  homeworkFullStyle: 'पूरा हल',
  homeworkHintLabel: 'संकेत',
  homeworkHintFirst: 'पहले संकेत',
  homeworkClassLevel: 'कक्षा स्तर',
  homeworkLevel58: 'कक्षा 5–8',
  homeworkLevel910: 'कक्षा 9–10',
  homeworkLevel1112: 'कक्षा 11–12',
  homeworkLevelCollege: 'कॉलेज',
  homeworkAnswerStyle: 'उत्तर शैली',
  homeworkEmptyHeadline: 'आज हम क्या हल कर रहे हैं?',
  homeworkAnswerLabel: 'उत्तर',
  switchToChat: 'चैट पर जाएं',
  homeworkSubjects: {
    math: 'गणित',
    science: 'विज्ञान',
    english: 'अंग्रेज़ी',
    hindi: 'हिन्दी',
    nepali: 'नेपाली',
    social: 'सामाजिक अध्ययन',
    computer: 'कंप्यूटर',
    other: 'अन्य',
  },
  homeworkSuggestions: [
    {
      label: '2x + 5 = 17 को चरणबद्ध हल करें',
      prompt: '2x + 5 = 17 को चरणबद्ध हल करें',
    },
    {
      label: 'कक्षा 8 के लिए प्रकाश संश्लेषण समझाइए',
      prompt: 'कक्षा 8 के लिए प्रकाश संश्लेषण (photosynthesis) सरल शब्दों में समझाइए',
    },
    {
      label: 'न्यूटन का दूसरा नियम उदाहरण सहित',
      prompt: 'न्यूटन का दूसरा नियम एक उदाहरण सहित समझाइए',
    },
  ],
  imagePill: 'इमेज',
  imageModeBanner: 'इमेज मोड',
  imageNewChatToast: 'नई इमेज चैट शुरू हुई',
  imageEmptyHeadline: 'मुझे क्या बनाना चाहिए?',
  imageSuggestions: [
    {
      label: 'रात में फटते ज्वालामुखी की असली फ़ोटो',
      prompt: 'A real photo of a volcano erupting at night',
    },
    {
      label: 'स्कूल साइंस लैब की वास्तविक फ़ोटो',
      prompt: 'A realistic photo of a school science lab',
    },
    {
      label: 'सूर्योदय के समय हिमालय की फ़ोटो',
      prompt: 'A photo of the Himalayas at sunrise',
    },
    {
      label: 'सुबह की ओस वाली हरी पत्ती का क्लोज़-अप',
      prompt: 'A close-up photo of a green leaf with morning dew',
    },
  ],
  imageStyles: {
    photo: 'फ़ोटो',
    cartoon: '2D कार्टून',
    watercolor: 'वॉटरकलर',
    diagram: 'साफ़ आरेख',
  },
  imageDrawing: 'इमेज बन रही है...',
  imageMadeWithAi: 'बनाया गया: AI इमेज',
  imageMadeWithPuter: 'बनाया गया: AI इमेज',
  imageMadeWithSvg: 'बनाया गया: वेक्टर ड्रॉइंग',
  imageFallbackToast: 'अभी AI इमेज उपलब्ध नहीं है, इसलिए मैंने इसे वेक्टर चित्र के रूप में बनाया है।',
  imageDownloadBtn: 'डाउनलोड',
  imageMakeAnother: 'एक और बनाएँ',
  imageUseAsVideoStart: 'वीडियो स्टार्ट के रूप में रखें',
  imageVideoStartSaved: 'वीडियो स्टार्ट फ़्रेम के रूप में सेव हो गया।',
  imageRecentGallery: 'हाल की इमेज',
  imageCopyPromptBtn: 'प्रॉम्प्ट कॉपी करें',
  imagePromptCopied: 'प्रॉम्प्ट कॉपी हो गया',
  imageRegenerateBtn: 'एक और बनाएँ',
  imageVariationBtn: 'नया रूप',
  imagePreviewOpen: 'फुल-स्क्रीन व्यूअर खोलें',
  imagePreviewClose: 'व्यूअर बंद करें',
  imageStopBtn: 'रोकें',
  imageMissingLocal: 'यह चित्र केवल उसी डिवाइस पर उपलब्ध है जहाँ इसे बनाया गया था।',
  imagePromptTooLong: 'इमेज विवरण बहुत लंबा है। कृपया इसे {max} अक्षरों से कम रखें।',
  imagesLeftToday: 'आज बची इमेज',
  imagesUsageFormat: 'आज {limit} में से {used} इमेज उपयोग हुईं',
  imagesTodayFormat: 'आज की इमेज: {limit} में से {used}',
  imageDailyLimitReached: 'आज की इमेज पूरी हो गईं। कल फिर आएँ।',
  imageCreditsFinished: 'आपके फ्री क्रिएशन क्रेडिट्स अभी खत्म हो गए हैं।',
  imageUpgradeBtn: 'Upgrade',
  showFullPrompt: 'पूरा प्रॉम्प्ट दिखाएँ',
  showFullPromptDesc: 'इमेज बनाने के लिए भेजा गया पूरा प्रॉम्प्ट दिखाएँ',
  imageFullPromptLabel: 'पूरा प्रॉम्प्ट',
  videoPill: 'वीडियो',
  videoNewChatToast: 'नई वीडियो चैट शुरू हुई',
  animatePill: 'एनिमेट',
  animateEmptyHeadline: 'आज क्या एनिमेट करें?',
  animateImprovesNote: 'AUREX समय के साथ अपने स्टाइल बेहतर करता है',
  animateNewChatToast: 'नई एनिमेट चैट शुरू हुई',
  tasksPill: 'टास्क्स',
  tasksNewChatToast: 'टास्क्स मोड तैयार है',
  animateSuggestions: [
    'प्रकाश संश्लेषण कैसे काम करता है',
    'जल चक्र कैसे चलता है',
    'पृथ्वी पर मौसम क्यों बदलते हैं',
  ],
  videoEmptyHeadline: 'आज हम क्या बनाएँ?',
  videoSuggestions: [
    {
      label: 'ज्वालामुखी कैसे फटता है, सरल भाषा में',
      prompt: 'How a volcano erupts, explained simply',
    },
    {
      label: 'मधुमक्खी के जीवन का एक दिन',
      prompt: 'A day in the life of a honey bee',
    },
    {
      label: 'जल चक्र एक छोटी फ़िल्म के रूप में',
      prompt: 'The water cycle as a short film',
    },
  ],
  videoLooks: {
    realistic: 'रियलिस्टिक',
    '3d': '3D',
    cartoon: '2D कार्टून',
    educational: 'एजुकेशनल',
  },
  videoQualityFast: 'फ़ास्ट',
  videoQualityBest: 'बेस्ट',
  videoTodayFormat: 'आज का वीडियो: {limit} में से {used}',
  videoDailyLimitReached: 'आज का वीडियो पूरा हो गया। कल फिर आएँ।',
  accountSection: 'खाता और क्लाउड सिंक',
  signInGoogle: 'Google से साइन इन करें',
  signingIn: 'साइन इन हो रहा है...',
  signOut: 'साइन आउट',
  cloudSyncActive: 'Firebase से सिंक है',
  cloudSyncGuest: 'सभी डिवाइस पर चैट और सेटिंग्स सिंक करने के लिए साइन इन करें',
  signInError: 'Google साइन-इन पूरा नहीं हो सका। कृपया फिर प्रयास करें।',
};

const NE: Translations = {
  tagline: 'तपाईंको सरल दैनिक AI साथी',
  tapToStart: 'सुरु गर्न ट्याप गर्नुहोस्',
  skip: 'छोड्नुहोस्',
  menuLabel: 'मेनु खोल्नुहोस्',
  newChat: 'नयाँ च्याट',
  searchChats: 'च्याट खोज्नुहोस्',
  noChatsYet: 'अहिलेसम्म कुनै कुराकानी छैन',
  noMatchingChats: 'मिल्दो च्याट भेटिएन',
  chatActions: 'च्याट विकल्पहरू',
  rename: 'नाम बदल्नुहोस्',
  delete: 'मेटाउनुहोस्',
  renameChat: 'च्याटको नाम बदल्नुहोस्',
  renamePlaceholder: 'च्याट शीर्षक',
  save: 'सुरक्षित गर्नुहोस्',
  cancel: 'रद्द गर्नुहोस्',
  settings: 'सेटिङहरू',
  messagesLeftToday: 'आज बाँकी सन्देश: {count}',
  emptyHeadline: 'आज म तपाईंलाई के मद्दत गर्न सक्छु?',
  suggestions: [
    {
      label: 'विषय सरल भाषामा बुझ्नुहोस्',
      prompt: 'सोलार प्यानलले कसरी बिजुली उत्पादन गर्छ भनेर सरल भाषामा बुझाउनुहोस्।',
    },
    {
      label: 'विनम्र सन्देश लेख्नुहोस्',
      prompt: 'भोलिको बैठकको समय सार्नको लागि छोटो र विनम्र सन्देश लेख्न मद्दत गर्नुहोस्।',
    },
    {
      label: 'छिटो खानाको योजना बनाउनुहोस्',
      prompt: '२० मिनेटमा बन्ने ३ वटा छिटो र स्वस्थ शाकाहारी परिकार सुझाउनुहोस्।',
    },
    {
      label: 'कोडिङ वा भाषा अभ्यास गर्नुहोस्',
      prompt: 'सुरुवातीहरूका लागि एउटा सरल Python function को उदाहरण र छोटो व्याख्या दिनुहोस्।',
    },
    {
      label: 'आजका मुख्य समाचार',
      prompt: 'आजको ताजा समाचार सुनाउनुहोस्',
    },
  ],
  installApp: 'एप इन्स्टल गर्नुहोस् / होम स्क्रिनमा थप्नुहोस्',
  iosInstallHint: 'Share थिच्नुहोस्, त्यसपछि Add to Home Screen रोज्नुहोस्',
  dismiss: 'बन्द गर्नुहोस्',
  composerPlaceholder: `${APP_NAME} लाई सन्देश लेख्नुहोस्...`,
  send: 'सन्देश पठाउनुहोस्',
  stop: 'रोक्नुहोस्',
  disclaimer: 'AI ले गल्ती गर्न सक्छ। महत्वपूर्ण जानकारी जाँच गर्नुहोस्।',
  copy: 'जवाफ कपी गर्नुहोस्',
  copied: 'क्लिपबोर्डमा कपी भयो',
  regenerate: 'फेरि जवाफ बनाउनुहोस्',
  copyCode: 'कोड कपी गर्नुहोस्',
  scrollToBottom: 'तल स्क्रोल गर्नुहोस्',
  mode_chat: 'च्याट',
  mode_homework: 'गृहकार्य',
  mode_classwork: 'क्लासवर्क',
  mode_image: 'तस्वीर',
  mode_video: 'भिडियो',
  mode_animate: 'एनिमेट',
  mode_tasks: 'टास्क',
  voiceCallLabel: 'भ्वाइस कल',
  buildModeComingSoon: 'Build Mode – Coming Soon',
  classworkNewChatToast: 'नयाँ क्लासवर्क च्याट सुरु भयो',
  classworkEmptyHeadline: 'आज कक्षामा के सिक्दै हुनुहुन्छ?',
  classworkSuggestions: [
    {
      label: 'ओमको नियमको छोटो नोट बनाउनुहोस्',
      prompt: 'ओमको नियम (Ohm’s Law) को सूत्र र उदाहरणसहित सफा नोट बनाउनुहोस्।',
    },
    {
      label: 'फ्रान्सेली क्रान्तिको ५ बुँदे सारांश',
      prompt: 'फ्रान्सेली क्रान्तिका मुख्य कारण र परिणाम ५ सरल बुँदामा लेख्नुहोस्।',
    },
    {
      label: 'रैखिक समीकरणका अभ्यास प्रश्न',
      prompt: 'रैखिक समीकरणमा ३ वटा अभ्यास प्रश्न र उत्तर दिनुहोस्।',
    },
  ],
  toolsLabel: 'मोड र उपकरण',
  settingsTitle: 'सेटिङहरू',
  close: 'बन्द गर्नुहोस्',
  language: 'भाषा',
  langNameEn: 'English',
  langNameHi: 'हिन्दी',
  langNameNe: 'नेपाली',
  greetingVoice: 'स्वागत आवाज',
  greetingVoiceDesc: 'एप खोल्दा छोटो स्वागत सन्देश सुनाउनुहोस्',
  theme: 'थिम',
  themeSystem: 'सिस्टम',
  themeLight: 'लाइट',
  themeDark: 'डार्क',
  accentLabel: 'रंग छान्नुहोस्',
  accentNames: {
    ocean: 'समुद्री नीलो',
    emerald: 'पन्ना हरियो',
    violet: 'बैजनी',
    amber: 'अम्बर',
    rose: 'गुलाबी',
  },
  todaysUsage: 'आजको प्रयोग',
  usageFormat: 'आज {limit} मध्ये {used} सन्देश प्रयोग भयो',
  clearAllData: 'सबै डेटा मेटाउनुहोस्',
  clearConfirmTitle: 'सुरक्षित गरिएका सबै च्याट मेटाउने?',
  clearConfirmDesc: 'यसले यो डिभाइसमा रहेका सबै कुराकानी र सेटिङहरू हटाउनेछ।',
  confirmClear: 'हो, सबै मेटाउनुहोस्',
  dataCleared: 'सबै स्थानीय डेटा मेटाइयो',
  offlineNotice: 'अफलाइन — सुरक्षित गरिएका च्याटहरू पढ्न सकिन्छ',
  offlineSendBlocked: 'तपाईं अफलाइन हुनुहुन्छ। नयाँ सन्देश पठाउन इन्टरनेट जोड्नुहोस्।',
  updateAvailable: 'नयाँ अपडेट उपलब्ध छ, रिफ्रेस गर्न ट्याप गर्नुहोस्',
  networkError: `अहिले ${APP_NAME} सँग जडान हुन सकेन। कृपया फेरि प्रयास गर्नुहोस्।`,
  inputTooLong: 'सन्देश धेरै लामो भयो। कृपया {max} अक्षरभित्र राख्नुहोस्।',
  toggleSidebar: 'साइडबार खोल्नुहोस्/बन्द गर्नुहोस्',
  you: 'तपाईं',
  assistant: APP_NAME,
  attachPhotosVideos: 'फोटो र भिडियो',
  attachPhotosVideosDesc: 'ग्यालरीबाट धेरै फोटो वा भिडियो छान्नुहोस्',
  attachFiles: 'फाइल र PDF',
  attachFilesDesc: 'कागजात, PDF, कोड, CSV वा टेक्स्ट',
  webSearchToggle: 'वेब खोज',
  connectorsAndSkills: 'कनेक्टर र स्किल्स',
  connectorsTab: 'कनेक्टरहरू',
  skillsTab: 'स्किल्स',
  searchConnectorsPlaceholder: 'कनेक्टर र स्किल्स खोज्नुहोस्...',
  catAll: 'सबै',
  catConnected: 'जडित',
  catSearch: 'खोज',
  catKnowledge: 'ज्ञान',
  catDeveloper: 'डेभलपर',
  catProductivity: 'वर्कस्पेस',
  connectBtn: 'जडान गर्नुहोस्',
  disconnectBtn: 'विच्छेद गर्नुहोस्',
  connectedBadge: 'जडित',
  verifyAndConnect: 'जाँच र जडान गर्नुहोस्',
  verifying: 'जाँच हुँदैछ...',
  activeCount: '{count} सक्रिय',
  noConnectorsMatch: 'कुनै मिल्दो कनेक्टर वा स्किल भेटिएन।',
  usingTool: '{tool} प्रयोग हुँदैछ...',
  soundEffects: 'साउन्ड इफेक्ट',
  soundEffectsDesc: 'एप खुल्दा र जवाफ आउँदा हल्का ग्लास ध्वनि',
  sourcesLabel: 'स्रोतहरू',
  listenMessage: 'सुन्नुहोस्',
  stopAudio: 'अडियो रोक्नुहोस्',
  voiceInputStart: 'भ्वाइस इनपुट',
  voiceInputStop: 'सुन्न रोक्नुहोस्',
  voiceInputUnsupported: 'यो ब्राउजरमा भ्वाइस टाइपिङ समर्थित छैन।',
  connectorVerifiedToast: '{name} सफलतापूर्वक जडान भयो',
  liveCamera: 'लाइभ क्यामेरा',
  liveCameraDesc: 'लाइभ क्यामेराबाट वस्तु वा दृश्य देखाई मद्दत लिनुहोस्',
  liveScreen: 'लाइभ स्क्रिन सेयर',
  liveScreenDesc: 'आफ्नो स्क्रिन वा कोड सेयर गरेर लाइभ सल्लाह लिनुहोस्',
  liveCameraActive: 'लाइभ क्यामेरा चालु',
  liveScreenActive: 'लाइभ स्क्रिन चालु',
  analyzeNow: 'अहिले जाँच्नुहोस्',
  flipCamera: 'क्यामेरा पल्टाउनुहोस्',
  stopLive: 'सेयर बन्द गर्नुहोस्',
  voiceReplyOn: 'आवाज जवाफ',
  liveCameraBlocked:
    'क्यामेरा अनुमति रोकिएको छ। ब्राउजरमा क्यामेरा अनुमति खोलेर + मेनुबाट फेरि प्रयास गर्नुहोस्।',
  liveScreenBlocked:
    'स्क्रिन सेयर रद्द वा रोकिएको छ। सुरु गर्न + मेनुबाट लाइभ स्क्रिन सेयर छान्नुहोस्।',
  liveUnsupported: 'यो ब्राउजरमा लाइभ क्यामेरा वा स्क्रिन क्याप्चर समर्थित छैन।',
  newsRegion: 'समाचार क्षेत्र',
  newsRegionNepal: 'नेपाल',
  newsRegionIndia: 'भारत',
  newsRegionWorld: 'विश्व',
  effectsLabel: 'इफेक्ट्स',
  effectsFull: 'पूर्ण',
  effectsLight: 'हल्का',
  effectsOff: 'बन्द',
  smoothModeOn: 'स्मूथ मोड चालु',
  homeworkGroup: 'गृहकार्य',
  homeworkPill: 'गृहकार्य',
  homeworkModeBanner: 'गृहकार्य मोड',
  homeworkNewChatToast: 'नयाँ गृहकार्य च्याट सुरु भयो',
  homeworkFullStyle: 'पूरा हल',
  homeworkHintLabel: 'संकेत',
  homeworkHintFirst: 'पहिले संकेत',
  homeworkClassLevel: 'कक्षा स्तर',
  homeworkLevel58: 'कक्षा ५–८',
  homeworkLevel910: 'कक्षा ९–१०',
  homeworkLevel1112: 'कक्षा ११–१२',
  homeworkLevelCollege: 'कलेज',
  homeworkAnswerStyle: 'उत्तर शैली',
  homeworkEmptyHeadline: 'आज हामी के समाधान गर्दैछौं?',
  homeworkAnswerLabel: 'उत्तर',
  switchToChat: 'च्याटमा जानुहोस्',
  homeworkSubjects: {
    math: 'गणित',
    science: 'विज्ञान',
    english: 'अंग्रेजी',
    hindi: 'हिन्दी',
    nepali: 'नेपाली',
    social: 'सामाजिक अध्ययन',
    computer: 'कम्प्युटर',
    other: 'अन्य',
  },
  homeworkSuggestions: [
    {
      label: '2x + 5 = 17 चरणबद्ध हल गर्नुहोस्',
      prompt: '2x + 5 = 17 चरणबद्ध हल गर्नुहोस्',
    },
    {
      label: 'कक्षा ८ को लागि प्रकाश संश्लेषण बुझाउनुहोस्',
      prompt: 'कक्षा ८ को लागि प्रकाश संश्लेषण (photosynthesis) सरल भाषामा बुझाउनुहोस्',
    },
    {
      label: 'न्युटनको दोस्रो नियम उदाहरणसहित',
      prompt: 'न्युटनको दोस्रो नियम उदाहरणसहित बुझाउनुहोस्',
    },
  ],
  imagePill: 'तस्वीर',
  imageModeBanner: 'तस्वीर मोड',
  imageNewChatToast: 'नयाँ तस्वीर च्याट सुरु भयो',
  imageEmptyHeadline: 'मैले के चित्र बनाऊँ?',
  imageSuggestions: [
    {
      label: 'राति ज्वालामुखी विस्फोटको वास्तविक फोटो',
      prompt: 'A real photo of a volcano erupting at night',
    },
    {
      label: 'विद्यालयको साइन्स ल्याबको वास्तविक फोटो',
      prompt: 'A realistic photo of a school science lab',
    },
    {
      label: 'सूर्योदयमा हिमालको फोटो',
      prompt: 'A photo of the Himalayas at sunrise',
    },
    {
      label: 'बिहानको शीत परेको हरियो पातको क्लोज-अप',
      prompt: 'A close-up photo of a green leaf with morning dew',
    },
  ],
  imageStyles: {
    photo: 'फोटो',
    cartoon: '२डी कार्टुन',
    watercolor: 'वाटरकलर',
    diagram: 'सफा चित्र',
  },
  imageDrawing: 'तस्वीर बन्दैछ...',
  imageMadeWithAi: 'बनाइएको: AI तस्वीर',
  imageMadeWithPuter: 'बनाइएको: AI तस्वीर',
  imageMadeWithSvg: 'बनाइएको: भेक्टर चित्र',
  imageFallbackToast: 'अहिले AI तस्वीर उपलब्ध छैन, त्यसैले मैले यसलाई भेक्टर चित्रको रूपमा बनाएको छु।',
  imageDownloadBtn: 'डाउनलोड',
  imageMakeAnother: 'अर्को बनाउनुहोस्',
  imageUseAsVideoStart: 'भिडियो स्टार्टमा राख्नुहोस्',
  imageVideoStartSaved: 'भिडियो स्टार्ट फ्रेममा सुरक्षित भयो।',
  imageRecentGallery: 'हालका तस्वीरहरू',
  imageCopyPromptBtn: 'प्रम्प्ट कपी गर्नुहोस्',
  imagePromptCopied: 'प्रम्प्ट कपी भयो',
  imageRegenerateBtn: 'अर्को बनाउनुहोस्',
  imageVariationBtn: 'फरक रूप',
  imagePreviewOpen: 'फुल-स्क्रिन भ्यूअर खोल्नुहोस्',
  imagePreviewClose: 'भ्यूअर बन्द गर्नुहोस्',
  imageStopBtn: 'रोक्नुहोस्',
  imageMissingLocal: 'यो तस्वीर जुन डिभाइसमा बनाइएको हो त्यहीँ मात्र सुरक्षित छ।',
  imagePromptTooLong: 'तस्वीर विवरण धेरै लामो भयो। कृपया {max} अक्षरभित्र राख्नुहोस्।',
  imagesLeftToday: 'आज बाँकी तस्वीर',
  imagesUsageFormat: 'आज {limit} मध्ये {used} तस्वीर प्रयोग भयो',
  imagesTodayFormat: 'आजका तस्वीर: {limit} मध्ये {used}',
  imageDailyLimitReached: 'आजका तस्वीर सकिए। भोलि फेरि आउनुहोस्।',
  imageCreditsFinished: 'तपाईंको नि:शुल्क क्रिएसन क्रेडिट अहिले सकिएको छ।',
  imageUpgradeBtn: 'Upgrade',
  showFullPrompt: 'पूरा प्रम्प्ट देखाउनुहोस्',
  showFullPromptDesc: 'तस्वीर बनाउन पठाइएको पूरा प्रम्प्ट देखाउनुहोस्',
  imageFullPromptLabel: 'पूरा प्रम्प्ट',
  videoPill: 'भिडियो',
  videoNewChatToast: 'नयाँ भिडियो च्याट सुरु भयो',
  animatePill: 'एनिमेट',
  animateEmptyHeadline: 'आज के एनिमेट गर्ने?',
  animateImprovesNote: 'AUREX समयसँगै आफ्ना स्टाइल सुधार्छ',
  animateNewChatToast: 'नयाँ एनिमेट च्याट सुरु भयो',
  tasksPill: 'टास्क',
  tasksNewChatToast: 'टास्क मोड तयार छ',
  animateSuggestions: [
    'प्रकाश संश्लेषण कसरी हुन्छ',
    'जल चक्र कसरी चल्छ',
    'पृथ्वीमा ऋतु किन बदलिन्छन्',
  ],
  videoEmptyHeadline: 'आज हामी के बनाऔँ?',
  videoSuggestions: [
    {
      label: 'ज्वालामुखी कसरी विस्फोट हुन्छ, सरल व्याख्या',
      prompt: 'How a volcano erupts, explained simply',
    },
    {
      label: 'माहुरीको जीवनको एक दिन',
      prompt: 'A day in the life of a honey bee',
    },
    {
      label: 'जलचक्र एउटा छोटो चलचित्रको रूपमा',
      prompt: 'The water cycle as a short film',
    },
  ],
  videoLooks: {
    realistic: 'यथार्थवादी',
    '3d': '3D',
    cartoon: '2D कार्टुन',
    educational: 'शैक्षिक',
  },
  videoQualityFast: 'फास्ट',
  videoQualityBest: 'बेस्ट',
  videoTodayFormat: 'आजको भिडियो: {limit} मध्ये {used}',
  videoDailyLimitReached: 'आजको भिडियो सकियो। भोलि फेरि आउनुहोस्।',
  accountSection: 'खाता र क्लाउड सिंक',
  signInGoogle: 'Google बाट साइन इन गर्नुहोस्',
  signingIn: 'साइन इन हुँदैछ...',
  signOut: 'साइन आउट',
  cloudSyncActive: 'Firebase सँग सिंक छ',
  cloudSyncGuest: 'सबै डिभाइसमा च्याट र सेटिङहरू सिंक गर्न साइन इन गर्नुहोस्',
  signInError: 'Google साइन-इन पूरा हुन सकेन। कृपया फेरि प्रयास गर्नुहोस्।',
};

const DICTIONARIES: Record<Lang, Translations> = {
  en: EN,
  hi: HI,
  ne: NE,
};

const LANG_STORAGE_KEY = 'opex_lang';

export function getStoredLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'hi' || saved === 'ne') {
      return saved;
    }
    const navLang = navigator.language?.toLowerCase() ?? '';
    if (navLang.startsWith('hi')) return 'hi';
    if (navLang.startsWith('ne')) return 'ne';
  } catch {
    // ignore storage access issues
  }
  return 'en';
}

export function setStoredLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}

export function getTranslations(lang: Lang): Translations {
  return DICTIONARIES[lang] ?? EN;
}

export function formatMessage(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(vars[key] ?? ''));
}
