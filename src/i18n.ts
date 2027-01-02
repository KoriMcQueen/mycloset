import { shadeOf, type Shade } from './lib/shade';
import { useSyncExternalStore } from 'react';
import type { Vibe } from './lib/vibe';
import type { Category, ClothingItem, ColorName, Season, Style, Subcategory } from './types';

const en = {
  closet: 'Closet', studio: 'Outfits', add: 'Add', calendar: 'Calendar', insights: 'Insights', settings: 'Settings',
  items: '{n} items', oneItem: '1 item', search: 'Search brand, colour, type', all: 'All', filters: 'Filters', clear: 'Clear', show: 'Show {n}',
  back: 'Back', undo: 'Undo', deleted: 'Item deleted', moved: 'Order changed', close: 'Close', cancel: 'Cancel',
  all_brands: 'All {n} brands', more_details: 'More details', less_details: 'Fewer details',
  category: 'Category', type: 'Type', color: 'Colour', season: 'Season', style: 'Style', brand: 'Brand',
  
  sort: 'Sort', sort_mine: 'My order', sort_newest: 'Newest', sort_brand: 'Brand', sort_price: 'Price',
  empty_title: 'Your closet is empty', empty_body: 'Add photos of your clothes. The background is removed on this phone.',
  no_match: 'Nothing matches these filters', clear_filters: 'Clear filters',
  add_title: 'Add clothes', take_photo: 'Take a photo', choose_photos: 'Choose photos', choose_hint: 'Pick several at once',
  import_file: 'Import a file', import_hint: 'A backup or your Acloset file',
  new_items: 'New items', new_hint: 'Choose a category for each item, then add them to the closet.', new_none: 'No new items waiting', new_waiting: 'New, still to finish: {x}',
  add_n: 'Add {n} to closet', pick_category: 'Choose category', queued: 'Waiting', working: 'Removing background',
  model_loading: 'Downloading the background remover, {n}%. This happens once.',
  bg_failed: 'The background is still in this photo', try_again: 'Try again', use_original: 'Use original photo', remove_bg: 'Remove background',
  unreadable: '{n} photos could not be read. Use JPEG, PNG or HEIC from your phone.', full: 'This phone is out of space for the app. Free some space, then try again.',
  details: 'Details', name: 'Name', price: 'Price', bought: 'Bought on', warmth: 'Warmth', warmth_1: 'Very light', warmth_2: 'Light', warmth_3: 'Medium', warmth_4: 'Warm', warmth_5: 'Very warm',
  rain: 'Good in the rain', rating: 'Rating', stars: '{n} out of 5', main_color: 'Main colour', 
  delete: 'Delete item', missing: 'This item is no longer in your closet',
  outfit_options: 'Outfit options', picture_options: 'Picture options', tap_to_save: 'Tap to save', save_image: 'Save as image', edit: 'Edit', delete_it: 'Delete', image_failed: 'The picture could not be made. Try again.',
  from_person: 'Photo of someone wearing it', from_person_hint: 'Keeps only the clothes', cut_person: 'Remove the person', cut_working: 'Looking for the clothes. This takes up to a minute.', cut_model: 'Downloading the clothes finder, {n}%. This happens once.', cut_pick: 'Choose what to keep', cut_keep: 'Keep {x}', cut_whole: 'Keep the whole photo', cut_none: 'No clothes were found on a person in this photo. It works for tops, jackets, trousers, skirts and dresses, not for shoes, bags or jewellery.', cut_failed: 'It did not work this time. Check the connection and try again.', garment_top: 'Shirt or jacket', garment_bottom: 'Trousers or skirt', garment_dress: 'Dress',
  shade: 'Shade', item_colors: 'Colours', main_one: 'Main', add_color: 'Add colour', make_main: 'Make main', take_off: 'Remove', mine: 'Mine', inspo: 'Inspiration', pictures: '{n} pictures', add_pictures: 'Add pictures',
  inspo_empty: 'Outfits you want to copy', inspo_empty_body: 'Save pictures from Pinterest to your photos and add them here.',
  inspo_deleted: 'Picture deleted', delete_picture: 'Delete picture',
  log_outfit: 'Log outfit', log_for: 'Log for {d}', log_new: 'Put together a new one', log_saved: 'Or choose a saved outfit',
  duplicate_outfit: 'Duplicate outfit', duplicated: 'Duplicated. This is the copy',
  oneOutfit: '1 outfit', outfits: '{n} outfits', no_outfits: 'No outfits yet', no_outfits_body: 'Tap the plus to create one, or import your Acloset file.', outfit: 'Outfit', show_as: 'Show outfits', mode_3d: '3D view', next: 'Next outfit', previous: 'Previous outfit', delete_outfit: 'Delete outfit', outfit_deleted: 'Outfit deleted', worn_in: 'Outfits with this item', no_3d: 'This device cannot show the figure', import_go: 'Add to closet', import_added: 'Added',
  day_look: 'Look of the day', another: 'Another look', spin: 'Spin it, tap to open', view_grid: 'Show as grid', view_globe: 'Show as globe', view_rail: 'Show on a rail', rail_hint: 'Swipe the rail, tap to look closer', tag_new: 'New', shelf_hint: 'Swipe for the next pair, tap for details', view_runway: 'Show as runway',
  loading: 'Loading your closet', demo_coming: '{x} still loading. Keep this page open.', theme: 'Theme', theme_studio: 'Studio', theme_mint: 'Mint', theme_bordeaux: 'Bordeaux', theme_olive: 'Olive', theme_leather: 'Leather',
  language: 'Language', currency: 'Currency for new items', storage: 'Storage', used: '{n} MB used on this phone', protected: 'Protected from automatic cleanup', not_protected: 'The browser may clear this data when space runs low. Keep a backup.',
  backup: 'Backup', backup_body: 'Your closet lives only on this phone. Save a backup file somewhere else.', backup_make: 'Create backup', backup_working: 'Creating backup, {n}%', backup_save: 'Save backup file', backup_never: 'No backup yet', backup_last: 'Last backup {d}', backup_failed: 'The backup could not be created. Free some space, then try again.',
  restore: 'Import or restore', restore_body: 'Adds what is missing. Items already here stay as they are.',
  import_title: 'Check before adding', import_counts: '{a} new, {b} already in your closet', import_other: 'Also adds {n} outfits, calendar days and inspiration pictures', import_add: 'Add {x}', import_working: 'Adding, {n}%', import_nothing: 'Everything in this file is already here', import_done: 'Added {x}', import_partial: 'Added {x}. {f} could not be added.', import_bad: 'This is not a Kolav file. Choose a .zip backup or import file.', import_newer: 'This file was made by a newer version. Update the app first.',
  install_title: 'Put Kolav on your Home Screen', install_body: 'It opens full screen, works offline, and keeps your closet on this phone.', install_1: 'Tap Share. In newer Safari it is inside the ••• button.', install_2: 'Choose Add to Home Screen.', install_3: 'Open Kolav from its icon.', install_why: 'Clothes added here in Safari do not move to the app, so start from the icon.', install_skip: 'Continue in Safari',
  update_ready: 'A new version is ready', update: 'Update',
  insights_empty: 'Add clothes to the closet, and what they are used for will show here.', count_by: 'Count by', by_outfits: 'In outfits', by_wears: 'Worn',
  used_outfits: '{p}% of your clothes are in an outfit', used_worn: 'You have worn {p}% of your clothes', used_of: '{n} of {of} items', skyline_hint: 'Slide along the lines to see each item',
  skyline_outfits: 'Each line is one item in its colour. The taller it is, the more outfits it is in.', skyline_worn: 'Each line is one item in its colour. The taller it is, the more days you wore it.',
  in_outfits: 'In {x}', in_none: 'Not in any outfit', never_worn: 'Not worn yet', worn_once: 'Worn once', worn_times: 'Worn {n} times',
  most_outfits: 'In the most outfits', most_worn: 'Worn the most', most_note: '{x} is in {n} of your {of} outfits.', not_in_outfits: '{n} not in any outfit', not_in_outfits_note: 'Tap one to start an outfit with it.', try_it: 'Start an outfit',
  not_worn: '{n} not worn yet', not_worn_note: 'By the days marked in the calendar.',
  weeks: 'Your weeks', weeks_empty: 'Mark what you wear each day. Then this shows what you really wear, how often, and what each wear costs.', mark_today: 'Mark today', weeks_note: 'Days marked in the last 7: {n}', days_of_7: '{n} of 7 days', this_week: 'Last 7 days',
  main_colors: 'Colours', kinds: 'Kinds of clothes', occasions: 'What your outfits suit', money: 'Value', money_empty: 'Add prices on the item pages to see what the closet is worth and what each wear costs.', money_note: 'By the prices on {n} of {of} items', per_wear: 'Lowest cost per wear', per_wear_empty: 'Appears after items with a price are marked as worn.',
  demo: 'Preview only. Changes may be lost, and new photos keep their background.', demo_backup: 'Backup works in the installed app, not in this preview.',
  credits: 'Background removal by IMG.LY, AGPL-3.0. Sprat typeface by Ethan Nakache, OFL 1.1. Weather by Open-Meteo.com, CC BY 4.0.',
  item: "Item", add_wishlist: "Add to wishlist", wishlist: "Wishlist", create_outfit: "Create an outfit", add_to_calendar: "Add to calendar", create_title: "How would you like to create it?", create_free: "Place freely", create_rows: "By category", create_layout: "Layout", create_ideas: "Suggestions", next_step: "Next", save: "Save", save_outfit: "Save outfit", outfit_saved: "Outfit saved", description: "Description", edit_outfit: "Edit outfit", remove: "Remove", to_front: "Bring to front", board_empty: "Tap clothes below to put them here", nothing_here: "Nothing here yet", shuffle: "Shuffle", pin: "Keep this one", remove_row: "Remove {x}", add_category: "Add category", all_clothes: "All clothes", with_wishlist: "With wishlist", any_season: "Any season", add_x: "Add {x}", layout_hint: "Tap a space to choose what goes there", more_ideas: "More ideas", no_ideas: "There are not enough clothes for this choice", edit_color: "Adjust colour", reset: "Reset", photo: "Photo", turn: "Rotate", before: "Before", real_color: "Match the real colour", real_color_hint: "Tap the photo on the colour that is off, then choose what it looks like in reality.", in_photo: "In the photo", in_reality: "In reality", color_saved: "Colour updated", brightness: "Brightness", contrast: "Contrast", saturation: "Saturation", tint: "Tint", warmth_tone: "Warmth", add_outfit: "Add outfit", date: "Date", logged: "Added to the calendar", day_removed: "Removed from the calendar", day_empty: "No outfit on this day", has_outfit: "has an outfit", deleted_outfit: "Deleted outfit", month_before: "Previous month", month_after: "Next month", bought_it: "I bought it", moved_closet: "Moved to the closet",
  version: "Version from {d}", more_today: "More ideas for today", ask_stylist: "Ask the stylist", stylist: "Stylist", weather_add: "Add weather", weather_none: "No weather right now", weather_where: "Where are you?", weather_privacy: "The city is used only to read the forecast from Open-Meteo. A rough position is enough.", city: "City", find: "Search", use_location: "Use my location", my_area: "My area", weather_failed: "The search did not work. Check the connection and try again.", location_denied: "The phone did not share a location. Search for your city.", city_none: "No city with this name", weather: "Weather", change: "Change", wear_this: "Wear this", not_for_me: "Not for me", no_noted: "Noted. You will see less like it.", chosen: "Chosen", wearing_today: "Today’s outfit", wearing_hint: "It is in your calendar.", see_ideas: "See other ideas", why_layers: "{a}–{b}°, so there is a layer to take off.", why_weather: "Right for {a}–{b}°.", why_rain: "Ready for rain.", why_neutral: "Quiet colours that go together.", why_accent: "One strong colour, {x}, and the rest is quiet.", why_saved: "One of your saved outfits.", why_rested: "You have not worn the {x} for {n} days.", why_wanted: "With {x}, as you asked.", chat_hello: "Where are you going today? Pick below or write, for example: “work, no jeans” or “something warmer with brown”.", chat_placeholder: "What do you need?", send: "Send", start_over: "Start over", thinking: "Looking through your closet", not_understood: "I did not get that. I understand occasions, weather, colours and types of clothes. For example: “dinner, black, no tie”.", no_match_wish: "Nothing in the closet fits all of that. Try leaving one thing out.", for_any: "How about these:", for_date: "For a date", for_work: "For work", for_evening: "For the evening", for_casual: "For an easy day", for_sport: "For sport", for_tomorrow: "for tomorrow", made_warmer: "warmer", made_lighter: "lighter", made_dressier: "more dressed up", made_simpler: "simpler", made_with: "with {x}", made_without: "without {x}", q_work: "Work", q_date: "Date", q_evening: "Evening out", q_casual: "Casual", q_sport: "Workout", q_tomorrow: "Tomorrow", q_other: "Something else", q_warmer: "Warmer", q_lighter: "Lighter", q_dressier: "More formal", q_simpler: "Less formal", ai: "Smart chat", ai_body: "The stylist works without this. With your own Claude API key it also understands free conversation. The list of your clothes, without photos, is then sent to Anthropic, and Anthropic charges your API account for use.", ai_key: "Claude API key", ai_on: "Smart chat is on", ai_remove: "Remove key", ai_get: "Get a key", ai_wrong: "A Claude key starts with sk-ant-", ai_bad_key: "Your Claude key was not accepted, so I answered without it.", ai_busy: "Claude is busy, so I answered without it.", ai_credit: "Your Claude API account is out of credit, so I answered without it.", ai_failed: "Claude could not be reached, so I answered without it.",
} as const;

type Key = keyof typeof en;

const he: Record<Key, string> = {
  closet: 'ארון', studio: 'לוקים', add: 'הוספה', calendar: 'יומן', insights: 'תובנות', settings: 'הגדרות',
  items: '{n} פריטים', oneItem: 'פריט אחד', search: 'חיפוש לפי מותג, צבע או סוג', all: 'הכול', filters: 'סינון', clear: 'ניקוי', show: 'הצגת {n}',
  back: 'חזרה', undo: 'ביטול הפעולה', deleted: 'הפריט נמחק', moved: 'הסדר השתנה', close: 'סגירה', cancel: 'ביטול',
  all_brands: 'כל {n} המותגים', more_details: 'פרטים נוספים', less_details: 'פחות פרטים',
  category: 'קטגוריה', type: 'סוג', color: 'צבע', season: 'עונה', style: 'סגנון', brand: 'מותג',
  
  sort: 'מיון', sort_mine: 'הסדר שלי', sort_newest: 'חדש ביותר', sort_brand: 'מותג', sort_price: 'מחיר',
  empty_title: 'הארון ריק', empty_body: 'אפשר להוסיף תמונות של הבגדים. הרקע מוסר כאן בטלפון.',
  no_match: 'אין פריטים שמתאימים לסינון', clear_filters: 'ניקוי הסינון',
  add_title: 'הוספת בגדים', take_photo: 'צילום תמונה', choose_photos: 'בחירת תמונות', choose_hint: 'אפשר לבחור כמה יחד',
  import_file: 'ייבוא קובץ', import_hint: 'גיבוי או קובץ מ-Acloset',
  new_items: 'פריטים חדשים', new_hint: 'צריך לבחור קטגוריה לכל פריט ואז להוסיף לארון.', new_none: 'אין פריטים חדשים שממתינים', new_waiting: 'חדשים להשלמה: {x}',
  add_n: 'הוספת {n} לארון', pick_category: 'בחירת קטגוריה', queued: 'ממתין', working: 'מסיר רקע',
  model_loading: 'מוריד את מסיר הרקע, {n}%. זה קורה פעם אחת.',
  bg_failed: 'הרקע עדיין מופיע בתמונה', try_again: 'ניסיון נוסף', use_original: 'שימוש בתמונה המקורית', remove_bg: 'הסרת רקע',
  unreadable: 'לא היה אפשר לקרוא {n} תמונות. מתאימים JPEG, PNG או HEIC מהטלפון.', full: 'אין מספיק מקום בטלפון. צריך לפנות מקום ולנסות שוב.',
  details: 'פרטים', name: 'שם', price: 'מחיר', bought: 'תאריך קנייה', warmth: 'רמת חימום', warmth_1: 'קליל מאוד', warmth_2: 'קליל', warmth_3: 'בינוני', warmth_4: 'חם', warmth_5: 'חם מאוד',
  rain: 'מתאים לגשם', rating: 'דירוג', stars: '{n} מתוך 5', main_color: 'צבע ראשי', 
  delete: 'מחיקת הפריט', missing: 'הפריט כבר לא בארון',
  outfit_options: 'אפשרויות ללוק', picture_options: 'אפשרויות לתמונה', tap_to_save: 'לחיצה לשמירה', save_image: 'שמירה כתמונה', edit: 'עריכה', delete_it: 'מחיקה', image_failed: 'לא הצלחנו ליצור את התמונה. אפשר לנסות שוב.',
  from_person: 'תמונה של מישהו לובש', from_person_hint: 'נשארים רק הבגדים', cut_person: 'הסרת האדם', cut_working: 'מחפש את הבגדים. זה לוקח עד דקה.', cut_model: 'מוריד את מזהה הבגדים, {n}%. זה קורה פעם אחת.', cut_pick: 'מה לשמור?', cut_keep: 'שמירת {x}', cut_whole: 'שמירת התמונה כמו שהיא', cut_none: 'לא נמצאו בגדים על אדם בתמונה. זה עובד לחולצות, ז׳קטים, מכנסיים, חצאיות ושמלות, ולא לנעליים, תיקים או תכשיטים.', cut_failed: 'זה לא הצליח הפעם. כדאי לבדוק את החיבור ולנסות שוב.', garment_top: 'חולצה או ז׳קט', garment_bottom: 'מכנסיים או חצאית', garment_dress: 'שמלה',
  shade: 'גוון', item_colors: 'צבעים', main_one: 'ראשי', add_color: 'הוספת צבע', make_main: 'הגדרה כראשי', take_off: 'הסרה', mine: 'שלי', inspo: 'השראה', pictures: '{n} תמונות', add_pictures: 'הוספת תמונות',
  inspo_empty: 'לוקים ששווה להעתיק', inspo_empty_body: 'שומרים תמונות מ-Pinterest בגלריה ומוסיפים אותן כאן.',
  inspo_deleted: 'התמונה נמחקה', delete_picture: 'מחיקת התמונה',
  log_outfit: 'רישום לוק', log_for: 'רישום ל-{d}', log_new: 'הרכבת לוק חדש', log_saved: 'או בחירה מהלוקים השמורים',
  duplicate_outfit: 'שכפול הלוק', duplicated: 'שוכפל. זה העותק',
  oneOutfit: 'לוק אחד', outfits: '{n} לוקים', no_outfits: 'עדיין אין לוקים', no_outfits_body: 'לחיצה על הפלוס יוצרת לוק, ואפשר גם לייבא קובץ מ-Acloset.', outfit: 'לוק', show_as: 'תצוגת לוקים', mode_3d: 'תצוגת תלת־ממד', next: 'הלוק הבא', previous: 'הלוק הקודם', delete_outfit: 'מחיקת הלוק', outfit_deleted: 'הלוק נמחק', worn_in: 'לוקים עם הפריט', no_3d: 'המכשיר לא יכול להציג את הדמות', import_go: 'הוספה לארון', import_added: 'נוסף',
  day_look: 'הלוק של היום', another: 'לוק אחר', spin: 'מסובבים, ולוחצים כדי לפתוח', view_grid: 'תצוגת רשת', view_globe: 'תצוגת כדור', view_rail: 'תצוגת קולב', rail_hint: 'מחליקים לאורך המוט, ולוחצים כדי להתקרב', tag_new: 'חדש', shelf_hint: 'מחליקים לזוג הבא, ולוחצים לפרטים', view_runway: 'תצוגת מסלול',
  loading: 'טוען את הארון', demo_coming: 'עוד {x} בטעינה. כדאי להשאיר את הדף פתוח.', theme: 'ערכת צבעים', theme_studio: 'סטודיו', theme_mint: 'מנטה', theme_bordeaux: 'בורדו', theme_olive: 'זית', theme_leather: 'עור',
  language: 'שפה', currency: 'מטבע לפריטים חדשים', storage: 'אחסון', used: '{n} MB בשימוש בטלפון הזה', protected: 'מוגן ממחיקה אוטומטית', not_protected: 'הדפדפן עלול למחוק את המידע כשאין מקום. חשוב לשמור גיבוי.',
  backup: 'גיבוי', backup_body: 'הארון נשמר רק בטלפון הזה. כדאי לשמור קובץ גיבוי במקום אחר.', backup_make: 'יצירת גיבוי', backup_working: 'יוצר גיבוי, {n}%', backup_save: 'שמירת קובץ הגיבוי', backup_never: 'עדיין אין גיבוי', backup_last: 'גיבוי אחרון {d}', backup_failed: 'לא היה אפשר ליצור גיבוי. צריך לפנות מקום ולנסות שוב.',
  restore: 'ייבוא או שחזור', restore_body: 'מוסיף את מה שחסר. פריטים שכבר קיימים לא משתנים.',
  import_title: 'בדיקה לפני הוספה', import_counts: '{a} חדשים, {b} כבר בארון', import_other: 'יתווספו גם {n} לוקים, ימים ביומן ותמונות השראה', import_add: 'הוספה: {x}', import_working: 'מוסיף, {n}%', import_nothing: 'כל מה שבקובץ כבר נמצא כאן', import_done: 'נוסף לארון: {x}', import_partial: 'נוסף לארון: {x}. לא נוספו: {f}.', import_bad: 'זה לא קובץ של Kolav. צריך לבחור קובץ ‎.zip‎ של גיבוי או ייבוא.', import_newer: 'הקובץ נוצר בגרסה חדשה יותר. צריך לעדכן קודם את האפליקציה.',
  install_title: 'להוסיף את Kolav למסך הבית', install_body: 'נפתחת על כל המסך, עובדת בלי אינטרנט ושומרת את הארון בטלפון הזה.', install_1: 'לוחצים על שיתוף. ב-Safari החדש הוא בתוך כפתור ה-•••.', install_2: 'בוחרים הוספה למסך הבית.', install_3: 'פותחים את Kolav מהאייקון.', install_why: 'בגדים שנוספו כאן ב-Safari לא עוברים לאפליקציה, לכן מתחילים מהאייקון.', install_skip: 'להמשיך ב-Safari',
  update_ready: 'יש גרסה חדשה', update: 'עדכון',
  insights_empty: 'אחרי שיהיו בגדים בארון, כאן יופיע כמה משתמשים בהם.', count_by: 'ספירה לפי', by_outfits: 'בלוקים', by_wears: 'לבישות',
  used_outfits: '{p}% מהבגדים שלך נמצאים בלוק', used_worn: 'לבשת {p}% מהבגדים שלך', used_of: '{n} מתוך {of} פריטים', skyline_hint: 'מחליקים על הקווים כדי לראות כל פריט',
  skyline_outfits: 'כל קו הוא פריט בצבע שלו. ככל שהקו גבוה יותר, הפריט נמצא ביותר לוקים.', skyline_worn: 'כל קו הוא פריט בצבע שלו. ככל שהקו גבוה יותר, לבשת את הפריט ביותר ימים.',
  in_outfits: 'נמצא ב: {x}', in_none: 'לא נמצא באף לוק', never_worn: 'עוד לא נלבש', worn_once: 'נלבש פעם אחת', worn_times: 'נלבש {n} פעמים',
  most_outfits: 'בהכי הרבה לוקים', most_worn: 'הכי הרבה נלבשו', most_note: '{x}: נמצא ב-{n} מתוך {of} הלוקים שלך.', not_in_outfits: '{n} לא נמצאים באף לוק', not_in_outfits_note: 'לחיצה על פריט מתחילה איתו לוק חדש.', try_it: 'התחלת לוק',
  not_worn: '{n} עוד לא נלבשו', not_worn_note: 'לפי הימים שסומנו ביומן.',
  weeks: 'השבועות שלך', weeks_empty: 'כדאי לסמן כל יום מה לובשים. אז יופיע כאן מה באמת נלבש, כמה פעמים, וכמה עולה כל לבישה.', mark_today: 'סימון היום', weeks_note: 'ימים שסומנו ב-7 הימים האחרונים: {n}', days_of_7: '{n} מתוך 7 ימים', this_week: '7 הימים האחרונים',
  main_colors: 'צבעים', kinds: 'סוגי בגדים', occasions: 'למה הלוקים שלך מתאימים', money: 'שווי', money_empty: 'כדאי להוסיף מחירים בדפי הפריטים כדי לראות כמה שווה הארון וכמה עולה כל לבישה.', money_note: 'לפי המחירים של {n} מתוך {of} פריטים', per_wear: 'העלות הנמוכה ביותר ללבישה', per_wear_empty: 'יופיע אחרי שפריטים עם מחיר יסומנו כנלבשים.',
  demo: 'תצוגה מקדימה בלבד. שינויים עלולים להימחק, והרקע לא מוסר מתמונות חדשות.', demo_backup: 'הגיבוי עובד באפליקציה המותקנת, לא בתצוגה המקדימה.',
  credits: 'הסרת רקע: IMG.LY, ברישיון AGPL-3.0. הפונט Sprat: Ethan Nakache, ברישיון OFL 1.1. מזג האוויר: Open-Meteo.com, ברישיון CC BY 4.0.',
  item: "פריט", add_wishlist: "הוספה לרשימת המשאלות", wishlist: "משאלות", create_outfit: "יצירת לוק", add_to_calendar: "הוספה ליומן", create_title: "איך ליצור את הלוק?", create_free: "מיקום חופשי", create_rows: "לפי קטגוריה", create_layout: "תבנית", create_ideas: "הצעות", next_step: "הבא", save: "שמירה", save_outfit: "שמירת הלוק", outfit_saved: "הלוק נשמר", description: "תיאור", edit_outfit: "עריכת הלוק", remove: "הסרה", to_front: "הבאה לחזית", board_empty: "לחיצה על בגד למטה שמה אותו כאן", nothing_here: "אין כאן עדיין כלום", shuffle: "ערבוב", pin: "להשאיר את זה", remove_row: "הסרת {x}", add_category: "הוספת קטגוריה", all_clothes: "כל הבגדים", with_wishlist: "כולל משאלות", any_season: "כל העונות", add_x: "הוספת {x}", layout_hint: "לחיצה על מקום פותחת בחירה של פריט", more_ideas: "עוד רעיונות", no_ideas: "אין מספיק בגדים לבחירה הזו", edit_color: "דיוק הצבע", reset: "איפוס", photo: "תמונה", turn: "סיבוב", before: "לפני", real_color: "התאמה לצבע האמיתי", real_color_hint: "לוחצים בתמונה על הצבע הלא מדויק, ואז בוחרים איך הוא נראה במציאות.", in_photo: "בתמונה", in_reality: "במציאות", color_saved: "הצבע עודכן", brightness: "בהירות", contrast: "ניגודיות", saturation: "רוויה", tint: "גוון", warmth_tone: "חום", add_outfit: "הוספת לוק", date: "תאריך", logged: "נוסף ליומן", day_removed: "הוסר מהיומן", day_empty: "אין לוק ביום הזה", has_outfit: "יש לוק", deleted_outfit: "לוק שנמחק", month_before: "החודש הקודם", month_after: "החודש הבא", bought_it: "קניתי את זה", moved_closet: "עבר לארון",
  version: "גרסה מ-{d}", more_today: "עוד הצעות להיום", ask_stylist: "שאלה לסטייליסט", stylist: "סטייליסט", weather_add: "הוספת מזג אוויר", weather_none: "אין כרגע מזג אוויר", weather_where: "איפה אתה?", weather_privacy: "העיר משמשת רק לקריאת התחזית מ-Open-Meteo. מספיק מיקום משוער.", city: "עיר", find: "חיפוש", use_location: "לפי המיקום שלי", my_area: "האזור שלי", weather_failed: "החיפוש לא הצליח. כדאי לבדוק את החיבור ולנסות שוב.", location_denied: "הטלפון לא שיתף מיקום. אפשר לחפש את העיר.", city_none: "אין עיר בשם הזה", weather: "מזג אוויר", change: "שינוי", wear_this: "לובש את זה", not_for_me: "לא בשבילי", no_noted: "רשמתי. יופיע פחות מזה.", chosen: "נבחר", wearing_today: "הלוק של היום", wearing_hint: "הוא רשום ביומן.", see_ideas: "הצעות אחרות", why_layers: "‎{a}–{b}°‎, אז יש שכבה שאפשר להוריד.", why_weather: "מתאים ל-‎{a}–{b}°‎.", why_rain: "מתאים לגשם.", why_neutral: "צבעים שקטים שהולכים יחד.", why_accent: "צבע אחד בולט, {x}, והשאר שקט.", why_saved: "אחד הלוקים ששמרת.", why_rested: "לא לבשת {n} ימים: {x}.", why_wanted: "עם {x}, כמו שביקשת.", chat_hello: "לאן הולכים היום? אפשר לבחור למטה או לכתוב, למשל: \"עבודה, בלי ג'ינס\" או \"משהו חם יותר עם חום\".", chat_placeholder: "מה צריך?", send: "שליחה", start_over: "התחלה מחדש", thinking: "מחפש בארון שלך", not_understood: "לא הבנתי. אני מבין אירועים, מזג אוויר, צבעים וסוגי בגדים. למשל: \"ארוחת ערב, שחור, בלי עניבה\".", no_match_wish: "אין בארון משהו שמתאים לכל זה. כדאי לוותר על פרט אחד.", for_any: "מה דעתך על אלה:", for_date: "לדייט", for_work: "לעבודה", for_evening: "לערב", for_casual: "ליום רגוע", for_sport: "לספורט", for_tomorrow: "למחר", made_warmer: "חם יותר", made_lighter: "קליל יותר", made_dressier: "רשמי יותר", made_simpler: "פחות רשמי", made_with: "עם {x}", made_without: "בלי {x}", q_work: "עבודה", q_date: "דייט", q_evening: "יציאה בערב", q_casual: "יומיומי", q_sport: "אימון", q_tomorrow: "מחר", q_other: "משהו אחר", q_warmer: "חם יותר", q_lighter: "קליל יותר", q_dressier: "יותר רשמי", q_simpler: "פחות רשמי", ai: "צ'אט חכם", ai_body: "הסטייליסט עובד גם בלי זה. עם מפתח API משלך של Claude הוא מבין גם שיחה חופשית. במקרה כזה רשימת הבגדים, בלי תמונות, נשלחת ל-Anthropic, והשימוש מחויב בחשבון ה-API שלך.", ai_key: "מפתח API של Claude", ai_on: "הצ'אט החכם פועל", ai_remove: "הסרת המפתח", ai_get: "קבלת מפתח", ai_wrong: "מפתח של Claude מתחיל ב-sk-ant-", ai_bad_key: "המפתח של Claude לא התקבל, אז עניתי בלעדיו.", ai_busy: "Claude עמוס כרגע, אז עניתי בלעדיו.", ai_credit: "נגמר הקרדיט בחשבון ה-API, אז עניתי בלי Claude.", ai_failed: "לא היה אפשר להגיע ל-Claude, אז עניתי בלעדיו.",
};

/** Descriptions of whole outfits. */
const vibes: Record<Vibe, [string, string]> = {
  elegant_evening: ["Elegant evening", "ערב אלגנטי"],
  business_formal: ["Business formal", "עסקי רשמי"],
  business_casual: ["Business casual", "ביזנס קז'ואל"],
  smart_casual: ["Smart casual", "סמארט קז'ואל"],
  quiet_elegance: ["Quiet elegance", "אלגנטיות שקטה"],
  modern_classic: ["Modern classic", "קלאסי מודרני"],
  evening_out: ["Evening out", "יציאה בערב"],
  casual_friday: ["Casual Friday", "שישי קז'ואל"],
  cozy_weekend: ["Cozy weekend", "סופ\"ש נעים"],
  relaxed_weekend: ["Relaxed weekend", "סופ\"ש רגוע"],
  everyday_street: ["Everyday street", "סטריט יומיומי"],
  layered_street: ["Layered street", "סטריט בשכבות"],
  varsity_street: ["Varsity street", "סטריט קולג'"],
  basketball_street: ["Basketball street", "סטריט כדורסל"],
  workwear: ["Workwear", "וורקוור"],
  athleisure: ["Athleisure", "ספורטיבי נוח"],
  sporty_chic: ["Sporty chic", "ספורט שיק"],
  easy_summer: ["Easy summer", "קיץ קליל"],
  summer_smart: ["Smart summer", "קיץ מוקפד"],
  winter_layers: ["Winter layers", "שכבות חורף"],
};

type Term = Category | Subcategory | ColorName | Season | Style;
const terms: Record<Term, [string, string]> = {
  top: ['Tops', 'חלק עליון'], bottom: ['Bottoms', 'חלק תחתון'], outerwear: ['Outerwear', 'עליוניות'], shoes: ['Shoes', 'נעליים'], bag: ['Bags', 'תיקים'], accessory: ['Accessories', 'אקססוריז'],
  tshirt: ['T-shirt', 'טי שירט'], polo: ['Polo', 'פולו'], shirt: ['Shirt', 'חולצה מכופתרת'], knit: ['Knitwear', 'סריג'], cardigan: ['Cardigan', 'קרדיגן'], sweatshirt: ['Sweatshirt', 'סווטשירט'], tank: ['Tank top', 'גופייה'],
  trousers: ['Trousers', 'מכנסיים'], jeans: ['Jeans', "ג'ינס"], joggers: ['Joggers', 'טרנינג'], shorts: ['Shorts', 'מכנסיים קצרים'], skirt: ['Skirt', 'חצאית'],
  dress: ['One-piece', 'חלק אחד'], onePiece: ['Dress', 'שמלה'], jumpsuit: ['Overalls', 'אוברול'],
  jacket: ['Jacket', "ז'קט"], leather: ['Leather jacket', "ז'קט עור"], overshirt: ['Overshirt', 'אוברשירט'], blazer: ['Blazer', 'בלייזר'], coat: ['Coat', 'מעיל'], vest: ['Vest', 'וסט'],
  sneakers: ['Sneakers', 'סניקרס'], loafers: ['Loafers', 'לואפרס'], boots: ['Boots', 'מגפיים'], sandals: ['Sandals', 'סנדלים'], formalShoes: ['Formal shoes', 'נעליים אלגנטיות'],
  backpack: ['Backpack', 'תיק גב'], tote: ['Tote', 'טוט'], crossbody: ['Crossbody', 'תיק צד'],
  watch: ['Watch', 'שעון'], belt: ['Belt', 'חגורה'], jewelry: ['Jewellery', 'תכשיט'], hat: ['Hat', 'כובע'], scarf: ['Scarf', 'צעיף'], sunglasses: ['Sunglasses', 'משקפי שמש'], tie: ['Tie', 'עניבה'],
  black: ['Black', 'שחור'], gray: ['Gray', 'אפור'], white: ['White', 'לבן'], beige: ['Beige', "בז'"], brown: ['Brown', 'חום'], burgundy: ['Burgundy', 'בורדו'], red: ['Red', 'אדום'], pink: ['Pink', 'ורוד'], orange: ['Orange', 'כתום'], yellow: ['Yellow', 'צהוב'], olive: ['Olive', 'זית'], green: ['Green', 'ירוק'], cyan: ['Cyan', 'טורקיז'], lightblue: ['Light blue', 'תכלת'], blue: ['Blue', 'כחול'], navy: ['Navy', 'כחול כהה'], purple: ['Purple', 'סגול'],
  spring: ['Spring', 'אביב'], summer: ['Summer', 'קיץ'], fall: ['Fall', 'סתיו'], winter: ['Winter', 'חורף'],
  casual: ['Casual', "קז'ואל"], work: ['Work', 'עבודה'], evening: ['Evening', 'ערב'], sport: ['Sport', 'ספורט'],
};

type Lang = 'en' | 'he';
let lang: Lang = 'en';
const listeners = new Set<() => void>();

export function setLang(next: Lang) {
  lang = next;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'he' ? 'rtl' : 'ltr';
  listeners.forEach((l) => l());
}

export const t = (key: Key, vars: Record<string, string | number> = {}) =>
  (lang === 'he' ? he : en)[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
export const vibeName = (v: Vibe) => vibes[v][lang === 'he' ? 1 : 0];
export const term = (key: Term) => terms[key][lang === 'he' ? 1 : 0];
export const shadeName = (s: Shade) => s.names[lang === 'he' ? 1 : 0];
export const countItems = (n: number) => (n === 1 ? t('oneItem') : t('items', { n }));
export const countOutfits = (n: number) => (n === 1 ? t('oneOutfit') : t('outfits', { n }));
export const showDate = (d: Date) => d.toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export const showDay = (day: string) => new Date(`${day}T12:00`).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { day: 'numeric', month: 'long' });
export const itemTitle = (i: ClothingItem) => i.name ?? (i.subcategory ? term(i.subcategory) : i.category ? term(i.category) : t('new_items'));

/** Text used by search, in both languages, so either one finds an item. */
export const searchText = (i: ClothingItem) =>
  [i.name, i.brand, ...[i.category, i.subcategory, ...i.colors.map((c) => c.name), ...i.seasons, ...i.styles].flatMap((k) => (k ? terms[k] : [])), ...i.colors.flatMap((_, n) => shadeOf(i, n)?.names ?? [])]
    .filter(Boolean).join(' ');

/** Re-renders the component when the language changes. */
export const useLang = () => useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => lang);
