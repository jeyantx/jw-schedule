// ============================================================================
// WORDS — every heading and label that appears on the schedules and their prints,
// as [Tamil, English]. The owner and admins can replace any of them on the Wording
// screen; the replacements live in meta.texts and are read through i18n.js word().
// ============================================================================
export const WORD_GROUPS = [
  { id: "sheet", area: "clm", title: ["வார நடு அட்டவணை", "Midweek sheet"], words: {
    "sheet.title": ["{name} சபையின் - நம் கிறிஸ்தவ வாழ்க்கையும் ஊழியமும் கூட்டத்திற்கான அட்டவணை", "{name} — Our Christian Life and Ministry Meeting Schedule"],
    "sheet.treasures": ["பைபிளில் இருக்கும் புதையல்கள்", "Treasures From God’s Word"],
    "sheet.apply": ["ஊழியத்தை நன்றாகச் செய்யுங்கள்", "Apply Yourself to the Field Ministry"],
    "sheet.living": ["கிறிஸ்தவர்களாக வாழுங்கள்", "Living as Christians"],
    "sheet.chairman": ["சேர்மன்", "Chairman"],
    "sheet.prayer": ["ஜெபம்", "Prayer"],
    "sheet.reading": ["வாசிப்பு", "Reading"],
    "sheet.min": ["நிமி", "min"],
    "sheet.note": ["குறிப்பு:", "Note:"],
    "sheet.bible": ["பைபிள் வாசிப்பு", "Bible reading"],
    "sheet.study": ["சபை பைபிள் படிப்பு", "Congregation Bible study"],
    "part.SC": ["பேச ஆரம்பிப்பது", "Starting a conversation"],
    "part.FU": ["மறுபடியும் சந்திப்பது", "Following up"],
    "part.MD": ["சீஷர்களை உருவாக்குவது", "Making disciples"],
    "part.EB": ["நம்பிக்கைகளை விளக்குவது", "Explaining your beliefs"],
    "part.T": ["பேச்சு", "Talk"],
    "part.D": ["கலந்தாலோசிப்பு", "Discussion"],
  } },
  { id: "print", area: "settings", title: ["மற்ற அச்சு அட்டவணைகள்", "The other printed sheets"], words: {
    "print.title": ["{name} சபையின் - {schedule}", "{name} — {schedule}"],
  } },
  { id: "weekend", area: "weekend", title: ["வார இறுதி அட்டவணை", "Weekend schedule"], words: {
    "weekend.heading": ["வார இறுதி கூட்டம்", "Weekend meeting"],
    "weekend.chairman": ["சேர்மன்", "Chairman"],
    "weekend.talk": ["பொதுப் பேச்சு", "Public talk"],
    "weekend.speaker": ["பேச்சாளர்", "Speaker"],
    "weekend.watchtower": ["காவற்கோபுரம்", "Watchtower"],
    "weekend.conductor": ["நடத்துபவர்", "Conductor"],
    "weekend.reader": ["வாசிப்பு", "Reader"],
    "weekend.regional": ["மண்டல மாநாடு", "Regional convention"],
    "weekend.circuit": ["வட்டார மாநாடு", "Circuit assembly"],
    "weekend.memorial": ["நினைவு நாள் நிகழ்ச்சி", "Memorial"],
    "weekend.overseer": ["வட்டாரக் கண்காணியின் சந்திப்பு", "Circuit overseer's visit"],
    "weekend.none": ["கூட்டம் இல்லை", "No meeting"],
  } },
  { id: "av", area: "av", title: ["ஒலி / ஒளி அட்டவணை", "Audio / video schedule"], words: {
    "av.heading": ["ஒலி / ஒளி அமைப்பு", "Audio / Video"],
  } },
  { id: "cleaning", area: "cleaning", title: ["சுத்தம் அட்டவணை", "Cleaning schedule"], words: {
    "cleaning.heading": ["சுத்தம் செய்தல்", "Cleaning"],
    "cleaning.group": ["குழு", "Group"],
    "cleaning.partA": ["பெருக்குதல் & கழிவறை", "Brooming & Toilet"],
    "cleaning.partB": ["துடைத்தல் & மேடை", "Mopping & Stage"],
    "cleaning.incharge": ["பொறுப்பாளர்", "In-charge"],
  } },
  { id: "fsm", area: "fsm", title: ["வெளி ஊழிய அட்டவணை", "Field service schedule"], words: {
    "fsm.heading": ["வெளி ஊழியக் கூட்டம்", "Field service meeting"],
    "fsm.time": ["நேரம்", "Time"],
    "fsm.loc": ["கூட்ட இடம்", "Meeting Location"],
    "fsm.field": ["வெளி ஊழியப் பகுதி", "Field Territory"],
    "fsm.conductor": ["நடத்துபவர்", "Conductor"],
  } },
  { id: "attendant", area: "attendant", title: ["வரவேற்பாளர் அட்டவணை", "Attendants schedule"], words: {
    "attendant.heading": ["வரவேற்பாளர்", "Attendants"],
    "attendant.hall": ["மண்டபம்", "Hall"],
    "attendant.entrance": ["நுழைவாயில்", "Entrance"],
    "attendant.video": ["வீடியோ கான்ஃபரன்ஸ்", "Video Conferencing"],
  } },
  { id: "roles", area: "publishers", title: ["பொறுப்புகள்", "Roles"], words: {
    "role.clm.chairman": ["சேர்மன்", "Chairman"],
    "role.clm.prayer": ["ஜெபம்", "Prayer"],
    "role.clm.opening": ["ஆரம்ப ஜெபம்", "Opening prayer"],
    "role.clm.closing": ["முடிவு ஜெபம்", "Closing prayer"],
    "role.clm.treasures": ["புதையல் பேச்சு", "Treasures Talk"],
    "role.clm.gems": ["ஆன்மீக முத்துகள்", "Spiritual Gems"],
    "role.clm.student": ["மாணவர்", "Student"],
    "role.clm.assistant": ["உதவியாளர்", "Assistant"],
    "role.clm.speech": ["மாணவர் பேச்சு", "Student talk"],
    "role.clm.discussion": ["கலந்தாலோசிப்பு", "Discussion"],
    "role.clm.living": ["வாழ்க்கை பகுதி", "Living Discussion"],
    "role.clm.cbs.conductor": ["பைபிள் படிப்பு நடத்துபவர்", "Bible Study Conductor"],
    "role.clm.cbs.reader": ["வாசிப்பாளர்", "Bible Study Reader"],
    "role.weekend.chairman": ["வார இறுதி சேர்மன்", "Weekend Chairman"],
    "role.weekend.talk": ["பொது பேச்சாளர்", "Public Talk Speaker"],
    "role.weekend.wt.conductor": ["காவற்கோபுர நடத்துபவர்", "Watchtower Conductor"],
    "role.weekend.wt.reader": ["காவற்கோபுர வாசிப்பாளர்", "Watchtower Reader"],
    "role.cleaning.incharge": ["சுத்தம் பொறுப்பாளர்", "Cleaning In-charge"],
    "role.fsm.conductor": ["வெளி ஊழிய நடத்துபவர்", "Field Service Conductor"],
    "role.attendant.attendant": ["வரவேற்பாளர்", "Attendant"],
  } },
];
// The usual audio / video parts. Their names are changed together with the list of
// parts (views/avParts.js), not on the Wording screen.
const AV_PARTS = {
  "av.mixer": ["ஆடியோ மிக்சர்", "Audio Mixer"],
  "av.media": ["மீடியா & Zoom", "Media & Zoom"],
  "av.micLeft": ["மைக் - இடது / மேடை", "Mic - Left / Stage"],
  "av.micRight": ["மைக் - வலது", "Mic - Right"],
};
export const WORDS = Object.assign({}, AV_PARTS, ...WORD_GROUPS.map((g) => g.words));
export const PORTION_CODES = ["SC", "FU", "MD", "EB", "T"];
// D is the part in that section led by an appointed brother with the audience: not a student part.
export const APPLY_CODES = [...PORTION_CODES, "D"];
