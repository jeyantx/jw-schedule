// ============================================================================
// i18n — UI label dictionary (English / Tamil). Publisher names are stored
// as typed (Tamil), independent of UI language.
// ============================================================================
const DICT = {
  en: {
    app: "Schedule", tagline: "Congregation scheduling",
    dashboard: "Dashboard", clm: "Midweek Meeting", weekend: "Weekend Meeting",
    av: "Audio / Video", cleaning: "Cleaning", fsm: "Field Service", attendant: "Attendants",
    publishers: "Publishers", groups: "Groups", access: "Members & Access", settings: "Settings",
    schedules: "Schedules", people: "People", admin: "Admin",
    signIn: "Sign in", email: "Email", continue: "Continue", signOut: "Sign out",
    createCong: "Create congregation", congName: "Congregation name", create: "Create",
    noCong: "No congregations yet", noCongHint: "Create one to get started, or ask an owner to add your email.",
    add: "Add", edit: "Edit", save: "Save", cancel: "Cancel", delete: "Delete", close: "Close",
    exportPdf: "Export PDF", print: "Print", search: "Search",
    name: "Name", nameEn: "Name (English)", gender: "Gender", brother: "Brother", sister: "Sister", group: "Group", roles: "Roles",
    active: "Active", inactive: "Inactive", assignee: "Assignee", assistant: "Assistant", reader: "Reader",
    portions: "Student Portions", baptized: "Baptized", exempt: "Exempt", helper: "Helper", images: "Images",
    all: "All", studentsOnly: "Students only", unbaptised: "Unbaptised", includeInactive: "Include inactive", count: "Count",
    chairman: "Chairman", prayer: "Prayer", date: "Date", none: "—", unassigned: "Unassigned",
    thisWeek: "This week", nextWeek: "Next week", gaps: "Open assignments", conflicts: "Conflicts", fairness: "Workload",
    history: "Assignment history", partners: "Partners", lastAssigned: "Last assigned", never: "Never",
    saving: "Saving…", saved: "Saved", offline: "Offline", online: "Online",
    addWeek: "Add week", duplicate: "Duplicate last", localNeeds: "Local Needs",
    // Student-portion bookkeeping — ND (Not Done) + volunteers
    notDone: "Not Done", markNd: "Mark ND", removeNd: "Remove ND", addNd: "Add ND",
    volunteer: "Volunteer", wasVolunteer: "Was a volunteer", isVolunteer: "Volunteered (last minute)",
    thisMonth: "This month", bibleReading: "Bible Reading",
    changeAssignment: "Change assignment",
   
    reading: "Reading", pleaseConfirm: "Please confirm", clear: "Clear", useText: "use this text", noMatches: "No matches", undo: "Undo",
    removed: "Removed", more: "More", assign: "Assign", overseer: "Group overseer", removedPerson: "(removed person)",
    retry: "Try again", serverDown: "Can't reach the server",
    serverDownHint: "Your schedules are safe on the server, but it isn't answering right now. Nothing has been deleted.",
    preparing: "Preparing…", downloaded: "Downloaded", unsaved: "Not saved yet", viewWeek: "Share this week",
    autoFill: "Auto-fill (wol)", manual: "Manual", autoFillMonth: "Auto-fill month",
    viewOnly: "View only", grant: "Add member", revoke: "Remove", permissions: "Permissions",
    view: "View", editPerm: "Edit", owner: "Owner", assignNext: "Assign to next open slot",
    confirmDelete: "Delete this?", required: "Required",
    minutes: "min", theme: "Theme", language: "Language", backup: "Backup / restore",
    // screens
    notMarked: "not marked for this", neverYet: "not yet", copyPrev: "Copy the previous one", clearRow: "Clear this date", editAll: "Edit all details",
    nextMeeting: "Next", today: "Today", allSet: "All set", viewOnlyNote: "View only", addDate: "Add another date", dateTaken: "That date already has an entry",
    nothingBefore: "There is no earlier entry to copy", home: "Home", schedule: "Schedule", collapse: "Collapse menu", expand: "Expand menu",
    me: "My assignments", whoAmI: "Choose your name to see your own assignments here", change: "Change", month: "Month",
    unassignedPeople: "Not in a group", addPerson: "Add a person", members: "Members", copied: "Copied",
  },
  ta: {
    app: "அட்டவணை", tagline: "சபை அட்டவணை",
    dashboard: "முகப்பு", clm: "வார நடு கூட்டம்", weekend: "வார இறுதி கூட்டம்",
    av: "ஒலி / ஒளி", cleaning: "சுத்தம்", fsm: "வெளி ஊழியம்", attendant: "வரவேற்பாளர்கள்",
    publishers: "பிரஸ்தாபிகள்", groups: "குழுக்கள்", access: "உறுப்பினர்கள்", settings: "அமைப்புகள்",
    schedules: "அட்டவணைகள்", people: "நபர்கள்", admin: "நிர்வாகம்",
    signIn: "உள்நுழை", email: "மின்னஞ்சல்", continue: "தொடரவும்", signOut: "வெளியேறு",
    createCong: "சபையை உருவாக்கு", congName: "சபையின் பெயர்", create: "உருவாக்கு",
    noCong: "சபைகள் இல்லை", noCongHint: "தொடங்க ஒன்றை உருவாக்கவும், அல்லது உரிமையாளரிடம் அணுகல் கேளுங்கள்.",
    add: "சேர்", edit: "திருத்து", save: "சேமி", cancel: "ரத்து", delete: "நீக்கு", close: "மூடு",
    exportPdf: "PDF ஏற்றுமதி", print: "அச்சிடு", search: "தேடு",
    name: "பெயர்", nameEn: "பெயர் (ஆங்கிலம்)", gender: "பாலினம்", brother: "சகோதரர்", sister: "சகோதரி", group: "குழு", roles: "பொறுப்புகள்",
    active: "செயலில்", inactive: "செயலற்ற", assignee: "பொறுப்பாளர்", assistant: "உதவியாளர்", reader: "வாசிப்பாளர்",
    portions: "பயிற்சி பகுதிகள்", baptized: "ஞானஸ்நானம் பெற்றவர்", exempt: "விதிவிலக்கு", helper: "உதவி", images: "படங்கள்",
    all: "அனைவரும்", studentsOnly: "மாணவர்கள் மட்டும்", unbaptised: "ஞானஸ்நானம் பெறாதவர்", includeInactive: "செயலற்றோரையும்", count: "எண்ணிக்கை",
    chairman: "சேர்மன்", prayer: "ஜெபம்", date: "தேதி", none: "—", unassigned: "நியமிக்கப்படவில்லை",
    thisWeek: "இந்த வாரம்", nextWeek: "அடுத்த வாரம்", gaps: "நிரப்பப்படாதவை", conflicts: "முரண்பாடுகள்", fairness: "பணிச்சுமை",
    history: "பணி வரலாறு", partners: "இணைந்தவர்கள்", lastAssigned: "கடைசி நியமனம்", never: "இல்லை",
    saving: "சேமிக்கிறது…", saved: "சேமித்தது", offline: "ஆஃப்லைன்", online: "ஆன்லைன்",
    addWeek: "வாரம் சேர்", duplicate: "நகல் எடு", localNeeds: "சபைத் தேவைகள்",
    // Student-portion bookkeeping — ND (Not Done) + volunteers
    notDone: "செய்யப்படவில்லை", markNd: "ND ஆகக் குறி", removeNd: "ND நீக்கு", addNd: "ND சேர்",
    volunteer: "தானாக முன்வந்தவர்", wasVolunteer: "தானாக முன்வந்தார்", isVolunteer: "கடைசி நேரத்தில் தானாக முன்வந்தார்",
    thisMonth: "இந்த மாதம்", bibleReading: "பைபிள் வாசிப்பு",
    changeAssignment: "நியமனத்தை மாற்று",
   
    reading: "வாசிப்பு", pleaseConfirm: "உறுதிப்படுத்தவும்", clear: "அகற்று", useText: "இந்த உரையைப் பயன்படுத்து", noMatches: "பொருத்தம் இல்லை", undo: "செயல்தவிர்",
    removed: "நீக்கப்பட்டது", more: "மேலும்", assign: "நியமி", overseer: "குழுக் கண்காணி", removedPerson: "(நீக்கப்பட்டவர்)",
    retry: "மீண்டும் முயற்சி", serverDown: "சேவையகத்தை அணுக முடியவில்லை",
    serverDownHint: "உங்கள் அட்டவணைகள் சேவையகத்தில் பாதுகாப்பாக உள்ளன; அது இப்போது பதிலளிக்கவில்லை. எதுவும் நீக்கப்படவில்லை.",
    preparing: "தயாராகிறது…", downloaded: "பதிவிறக்கப்பட்டது", unsaved: "இன்னும் சேமிக்கவில்லை", viewWeek: "இந்த வாரத்தைப் பகிர்",
    autoFill: "தானியங்கி (wol)", manual: "கைமுறை", autoFillMonth: "மாதம் தானியங்கி",
    viewOnly: "பார்வை மட்டும்", grant: "உறுப்பினர் சேர்", revoke: "நீக்கு", permissions: "அனுமதிகள்",
    view: "பார்வை", editPerm: "திருத்து", owner: "உரிமையாளர்", assignNext: "அடுத்த இடத்தில் நியமி",
    confirmDelete: "நீக்கவா?", required: "தேவை",
    minutes: "நிமி", theme: "தீம்", language: "மொழி", backup: "காப்பு / மீட்பு",
    // screens
    notMarked: "குறிக்கப்படவில்லை", neverYet: "இன்னும் இல்லை", copyPrev: "முந்தையதை நகலெடு", clearRow: "இந்தத் தேதியை அழி", editAll: "எல்லா விவரங்களும்",
    nextMeeting: "அடுத்தது", today: "இன்று", allSet: "எல்லாம் தயார்", viewOnlyNote: "பார்வை மட்டும்", addDate: "வேறு தேதி சேர்", dateTaken: "அந்தத் தேதிக்கு ஏற்கெனவே பதிவு உள்ளது",
    nothingBefore: "நகலெடுக்க முந்தைய பதிவு இல்லை", home: "முகப்பு", schedule: "அட்டவணை", collapse: "மெனுவைச் சுருக்கு", expand: "மெனுவை விரி",
    me: "என் நியமனங்கள்", whoAmI: "உங்கள் நியமனங்களைப் பார்க்க உங்கள் பெயரைத் தேர்ந்தெடுங்கள்", change: "மாற்று", month: "மாதம்",
    unassignedPeople: "குழுவில் இல்லாதவர்கள்", addPerson: "நபரைச் சேர்", members: "உறுப்பினர்கள்", copied: "நகலெடுக்கப்பட்டது",
  },
};

// Stored value is one of "ta" | "en" | "mixed". "mixed" = English app chrome
// with a Tamil schedule (tables + exports). Backward compatible: "ta"/"en"
// behave exactly as before.
let lang = localStorage.getItem("jw_lang") || "ta";
// Raw stored preference — used by the Settings UI to highlight the active choice.
export const getStoredLang = () => lang;
// UI / chrome language: "mixed" renders the English chrome, so it maps to "en".
export const getLang = () => (lang === "mixed" ? "en" : lang);
// Schedule-content language (tables, PDFs, weekly cards): Tamil in "mixed" mode,
// otherwise identical to the UI language.
export const getContentLang = () => (lang === "mixed" ? "ta" : getLang());
export const setLang = (l) => { lang = l; localStorage.setItem("jw_lang", l); };
// Chrome translation — follows the UI language.
export const t = (key) => (DICT[getLang()] && DICT[getLang()][key]) || DICT.en[key] || key;
// Content translation — follows the schedule-content language (dictionary labels
// used inside schedule tables/exports, e.g. column headers).
export const tc = (key) => (DICT[getContentLang()] && DICT[getContentLang()][key]) || DICT.en[key] || key;
// Always-English accessor — used by the login / onboarding screens.
export const en = (key) => DICT.en[key] || key;
