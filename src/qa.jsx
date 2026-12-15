// The "i" button next to every page title: a short Q&A about what the page shows and how to use it.
import { useRef } from 'react';
import { Info, X } from '@phosphor-icons/react';
import { useT } from './i18n.js';

const QA = {
  en: {
    title: 'Questions and answers', close: 'Close',
    prices: [
      ['What does this page show?', 'The monthly average price of each commodity Metis follows: Greek day-ahead power, the Greek power forwards and TTF gas. Each card gives the latest month, the change on a year ago and the lowest and highest month in the range you picked.'],
      ['What is the "rebased to 100" chart for?', 'It puts every series on the same scale by setting its first month to 100. You see which commodity moved most, whatever its unit or price level.'],
      ['What do the labels Official, Indicative and Internal use mean?', 'Official figures are published by the market or system operator. Indicative ones are reconstructed from public reports and show the shape of the market, not settlement values. Internal use marks data licensed for use inside Metis.'],
    ],
    dam: [
      ['What is the day-ahead price?', 'The price at which electricity for each hour (each 15 minutes since October 2025) of the next day clears on the Hellenic Energy Exchange. Most supply contracts for businesses are indexed to it.'],
      ['What is the difference between base and peak?', 'Base is the simple average of every hour. Peak is the average of Monday to Friday, 09:00 to 21:00 Athens time (08:00 to 20:00 CET, the exchange definition). If you consume mostly in working hours, peak is closer to what you pay.'],
      ['How do I read the price table?', 'Each row is an average up to the latest day: that day, the week, the month, the quarter and the year so far. The change compares it with the whole period before, for example this month so far against last month.'],
      ['What does the 52-week range tell me?', 'It is the lowest and the highest weekly average of the past year. The percentage shows where this week sits between the two: near 0% is cheap by the past year\'s standards, near 100% is expensive.'],
    ],
    imbalance: [
      ['What is the imbalance price?', 'What a supplier pays or receives for every MWh consumed above or below the schedule it declared. IPTO sets it for every 15 minutes.'],
      ['Why should a consumer care?', 'When imbalance prices run high, suppliers price that risk into their offers, and contracts that pass imbalance costs through become more expensive. Predictable consumption is worth more in those periods.'],
      ['Why are there gaps in the history?', 'IPTO has not published the files for some periods. A gap is missing data on IPTO\'s side, not a zero price.'],
    ],
    uplift: [
      ['What are the uplift accounts?', 'Three charges through which IPTO recovers balancing and system costs from all consumption, per MWh. They are added on top of the energy price.'],
      ['Are they in my bill?', 'Yes, usually inside the supplier\'s energy charge or as separate lines, depending on the contract. That is why the Metis cost formula adds all three to the day-ahead price.'],
      ['Which view should I use?', 'Monthly or quarterly averages for budgeting; the 15-minute view to see how uneven the charge is within a day.'],
    ],
    forward: [
      ['What is a forward curve?', 'The prices at which power or gas for future months, quarters and years trades today. It is the market\'s current price for delivery later, not a forecast.'],
      ['What do M+1, Q+1 and Y+1 mean?', 'The next month, the next quarter and the next calendar year, counted from the trade date. On 15 December, M+1 is January and Y+1 is the following year.'],
      ['What are backwardation and contango?', 'Backwardation: later contracts are cheaper than near ones. Contango: later contracts are more expensive. It tells you whether fixing a price for next year costs more or less than the coming month.'],
      ['How is the Buyometer reading made?', 'It compares the Y+1 price with its own average of the last 90 days. Clearly below the average reads Buy, clearly above reads Sell. It is a mechanical indicator; the signals Metis analysts publish are on the Buy or wait page.'],
    ],
    supply: [
      ['What is in the total supply cost?', 'The day-ahead price, the three uplift accounts, network losses for your voltage level and the regulator fee. Regulated charges and taxes are not included; they are checked on the Bill check page.'],
      ['How are losses calculated?', 'Energy is lost between the power plant and your meter, and you pay for it. The cost per MWh is the day-ahead price multiplied by the loss factor of your voltage level (medium or low).'],
      ['How do I read the waterfall?', 'It starts from the day-ahead price and adds one component per bar until it reaches the total. The table above it gives the same numbers with each component\'s share.'],
    ],
    profile: [
      ['What file do I upload?', 'Your consumption per hour or per 15 minutes, as Excel or CSV: one row per reading with the date and time and the consumption. You can drop several files at once (for example one per month); download the template to see the layout.'],
      ['How is the cost calculated?', 'Electricity: every hour of consumption × (day-ahead price of that hour + Uplift 1 + 2 + 3 + regulator fee). Gas: monthly consumption × the monthly average TTF price.'],
      ['What is the difference between "Days with all data" and "Full period"?', 'The first column counts only hours that have both an hourly day-ahead price and that day\'s uplift. The second covers your whole file: missing hours are priced at the monthly power average and the average uplift of the period.'],
      ['Can I change the regulator fee?', 'Yes. Type your own fee in €/MWh and press Calculate; otherwise the fee set by Metis is used.'],
    ],
    budget: [
      ['What does the budget show?', 'What your consumption would cost over the coming years at today\'s forward prices. It takes the monthly shape of a saved profile and prices each future month.'],
      ['Which price is used for each month?', 'The monthly contract when one is quoted (up to five months ahead), otherwise the quarter, otherwise the calendar year. For electricity, the average uplift of the last 12 months and the regulator fee are added.'],
      ['Is this a forecast?', 'No. It is the cost you could lock in today, more or less. Forward prices move every day, so run it again before a decision.'],
    ],
    bills: [
      ['What does the bill check do?', 'It reads your supplier\'s bill, recalculates the regulated charges from the consumption and power on it using the tariffs Metis maintains, and shows any difference per line.'],
      ['Is my bill stored?', 'The PDF is read inside your browser and is not uploaded. Only the figures you confirm are saved to your company\'s list.'],
      ['What is the MARK?', 'The unique registration number AADE (myDATA) gives every invoice. The page checks that the number on the bill has the right form and gives you the AADE link from the bill\'s QR code when the PDF contains it. Confirming it against AADE\'s records needs the company\'s own myDATA access.'],
      ['The figures were read wrongly. What now?', 'Bills differ from supplier to supplier, so every field can be corrected by hand before you press Check.'],
    ],
    signal: [
      ['What is a Buy or wait signal?', 'A short recommendation by Metis analysts for a commodity and a horizon: buy now, wait, or no clear edge, with the reasoning.'],
      ['How does it relate to the Buyometer?', 'The Buyometer reading at the top is mechanical: next year\'s price against its 90-day average. The signals below are written by analysts and also weigh fundamentals.'],
      ['Is it investment advice?', 'No. It is an indicative opinion to support your own procurement decision.'],
    ],
    advisory: [
      ['What can I ask?', 'Anything on your energy procurement: a tender or PPA offer to review, a hedging plan, a bill you do not understand.'],
      ['Who answers, and how fast?', 'A Metis analyst. You get an email when there is a reply, and the whole thread stays here.'],
    ],
    sources: [
      ['Where do the figures come from?', 'Day-ahead prices from the Hellenic Energy Exchange and ENTSO-E, imbalance and uplift from IPTO, forwards and TTF from EEX settlements. The table shows the source and the last update of each series.'],
      ['How often are they updated?', 'Every day at 09:00 Athens time. IPTO revises its files, so the last three weeks are re-read daily.'],
    ],
    team: [
      ['Who can I invite?', 'Up to three colleagues besides the owner. Analysts can upload profiles and open requests; viewers can read everything and change nothing.'],
    ],
  },
  el: {
    title: 'Ερωτήσεις και απαντήσεις', close: 'Κλείσιμο',
    prices: [
      ['Τι δείχνει αυτή η σελίδα;', 'Τη μέση μηνιαία τιμή κάθε προϊόντος που παρακολουθεί η Metis: ελληνικό ρεύμα Day-ahead, ελληνικά προθεσμιακά ρεύματος και αέριο TTF. Κάθε κάρτα δίνει τον τελευταίο μήνα, τη μεταβολή από πέρυσι και τον χαμηλότερο και υψηλότερο μήνα στο εύρος που επιλέξατε.'],
      ['Σε τι χρησιμεύει το διάγραμμα «βάση 100»;', 'Βάζει όλες τις σειρές στην ίδια κλίμακα, ορίζοντας τον πρώτο μήνα στο 100. Βλέπετε ποιο προϊόν κινήθηκε περισσότερο, ανεξάρτητα από τη μονάδα ή το επίπεδο τιμής του.'],
      ['Τι σημαίνουν οι ενδείξεις Επίσημα, Ενδεικτικά και Εσωτερική χρήση;', 'Τα επίσημα στοιχεία δημοσιεύονται από τον διαχειριστή της αγοράς ή του συστήματος. Τα ενδεικτικά έχουν ανασυντεθεί από δημόσιες αναφορές και δείχνουν την εικόνα της αγοράς, όχι τιμές εκκαθάρισης. Η εσωτερική χρήση αφορά δεδομένα με άδεια χρήσης εντός της Metis.'],
    ],
    dam: [
      ['Τι είναι η τιμή Day-ahead;', 'Η τιμή στην οποία εκκαθαρίζεται στο Ελληνικό Χρηματιστήριο Ενέργειας το ρεύμα για κάθε ώρα (κάθε 15λεπτο από τον Οκτώβριο 2025) της επόμενης ημέρας. Τα περισσότερα επαγγελματικά συμβόλαια προμήθειας συνδέονται με αυτήν.'],
      ['Ποια είναι η διαφορά βάσης και αιχμής;', 'Βάση είναι ο απλός μέσος όρος όλων των ωρών. Αιχμή είναι ο μέσος όρος Δευτέρας έως Παρασκευής, 09:00 έως 21:00 ώρα Αθήνας (08:00 έως 20:00 CET, ο ορισμός του χρηματιστηρίου). Αν καταναλώνετε κυρίως σε εργάσιμες ώρες, η αιχμή είναι πιο κοντά σε αυτό που πληρώνετε.'],
      ['Πώς διαβάζω τον πίνακα τιμών;', 'Κάθε γραμμή είναι μέσος όρος έως την τελευταία ημέρα: η ημέρα, η εβδομάδα, ο μήνας, το τρίμηνο και το έτος μέχρι σήμερα. Η μεταβολή συγκρίνει με ολόκληρη την προηγούμενη περίοδο, π.χ. ο μήνας έως τώρα με τον προηγούμενο μήνα.'],
      ['Τι μου λέει το εύρος 52 εβδομάδων;', 'Είναι ο χαμηλότερος και ο υψηλότερος εβδομαδιαίος μέσος του τελευταίου έτους. Το ποσοστό δείχνει πού βρίσκεται η τρέχουσα εβδομάδα ανάμεσά τους: κοντά στο 0% είναι φθηνά για τα δεδομένα του έτους, κοντά στο 100% ακριβά.'],
    ],
    imbalance: [
      ['Τι είναι η τιμή Imbalance;', 'Αυτό που πληρώνει ή εισπράττει ο προμηθευτής για κάθε MWh που καταναλώθηκε πάνω ή κάτω από το πρόγραμμα που δήλωσε. Την ορίζει ο ΑΔΜΗΕ για κάθε 15λεπτο.'],
      ['Γιατί ενδιαφέρει έναν καταναλωτή;', 'Όταν οι τιμές Imbalance είναι υψηλές, οι προμηθευτές ενσωματώνουν τον κίνδυνο στις προσφορές τους και τα συμβόλαια που μετακυλίουν το κόστος Imbalance ακριβαίνουν. Η προβλέψιμη κατανάλωση αξίζει περισσότερο σε αυτές τις περιόδους.'],
      ['Γιατί υπάρχουν κενά στο ιστορικό;', 'Ο ΑΔΜΗΕ δεν έχει δημοσιεύσει τα αρχεία για ορισμένες περιόδους. Το κενό σημαίνει ότι λείπουν δεδομένα από τον ΑΔΜΗΕ, όχι μηδενική τιμή.'],
    ],
    uplift: [
      ['Τι είναι οι λογαριασμοί Uplift;', 'Τρεις χρεώσεις με τις οποίες ο ΑΔΜΗΕ ανακτά κόστη εξισορρόπησης και συστήματος από όλη την κατανάλωση, ανά MWh. Προστίθενται πάνω στην τιμή ενέργειας.'],
      ['Υπάρχουν στον λογαριασμό μου;', 'Ναι, συνήθως μέσα στη χρέωση ενέργειας του προμηθευτή ή ως ξεχωριστές γραμμές, ανάλογα με το συμβόλαιο. Γι\' αυτό ο τύπος κόστους της Metis προσθέτει και τους τρεις στην τιμή Day-ahead.'],
      ['Ποια προβολή να χρησιμοποιήσω;', 'Μηνιαίους ή τριμηνιαίους μέσους για προϋπολογισμό· την προβολή 15λέπτου για να δείτε πόσο άνιση είναι η χρέωση μέσα στην ημέρα.'],
    ],
    forward: [
      ['Τι είναι η καμπύλη προθεσμιακών;', 'Οι τιμές στις οποίες διαπραγματεύεται σήμερα το ρεύμα ή το αέριο για μελλοντικούς μήνες, τρίμηνα και έτη. Είναι η σημερινή τιμή της αγοράς για μελλοντική παράδοση, όχι πρόβλεψη.'],
      ['Τι σημαίνουν τα M+1, Q+1 και Y+1;', 'Τον επόμενο μήνα, το επόμενο τρίμηνο και το επόμενο ημερολογιακό έτος, μετρώντας από την ημέρα συναλλαγής. Στις 15 Δεκεμβρίου, M+1 είναι ο Ιανουάριος και Y+1 το επόμενο έτος.'],
      ['Τι είναι backwardation και contango;', 'Backwardation: τα μακρινά συμβόλαια είναι φθηνότερα από τα κοντινά. Contango: τα μακρινά είναι ακριβότερα. Δείχνει αν το κλείδωμα τιμής για του χρόνου κοστίζει περισσότερο ή λιγότερο από τον επόμενο μήνα.'],
      ['Πώς προκύπτει η ένδειξη του Buyometer;', 'Συγκρίνει την τιμή Y+1 με τον δικό της μέσο όρο 90 ημερών. Καθαρά κάτω από τον μέσο δείχνει Buy, καθαρά πάνω δείχνει Sell. Είναι μηχανικός δείκτης· τα σήματα των αναλυτών της Metis βρίσκονται στη σελίδα Buy or wait.'],
    ],
    supply: [
      ['Τι περιλαμβάνει το συνολικό κόστος προμήθειας;', 'Την τιμή Day-ahead, τους τρεις λογαριασμούς Uplift, τις απώλειες δικτύου για την τάση σας και το τέλος διαχειριστή. Δεν περιλαμβάνονται ρυθμιζόμενες χρεώσεις και φόροι· αυτά ελέγχονται στη σελίδα Έλεγχος λογαριασμού.'],
      ['Πώς υπολογίζονται οι απώλειες;', 'Μέρος της ενέργειας χάνεται από τον σταθμό μέχρι τον μετρητή σας και το πληρώνετε. Το κόστος ανά MWh είναι η τιμή Day-ahead επί τον συντελεστή απωλειών της τάσης σας (μέση ή χαμηλή).'],
      ['Πώς διαβάζω το διάγραμμα waterfall;', 'Ξεκινά από την τιμή Day-ahead και προσθέτει ένα σκέλος ανά ράβδο μέχρι το σύνολο. Ο πίνακας από πάνω δίνει τους ίδιους αριθμούς με το μερίδιο κάθε σκέλους.'],
    ],
    profile: [
      ['Τι αρχείο ανεβάζω;', 'Την κατανάλωσή σας ανά ώρα ή ανά 15λεπτο, σε Excel ή CSV: μία γραμμή ανά μέτρηση με ημερομηνία, ώρα και κατανάλωση. Μπορείτε να σύρετε πολλά αρχεία μαζί (π.χ. ένα ανά μήνα)· κατεβάστε το πρότυπο για να δείτε τη διάταξη.'],
      ['Πώς υπολογίζεται το κόστος;', 'Ρεύμα: κάθε ώρα κατανάλωσης × (τιμή Day-ahead της ώρας + Uplift 1 + 2 + 3 + τέλος διαχειριστή). Αέριο: μηνιαία κατανάλωση × μέση μηνιαία τιμή TTF.'],
      ['Ποια η διαφορά «Ημέρες με πλήρη δεδομένα» και «Πλήρης περίοδος»;', 'Η πρώτη στήλη μετρά μόνο τις ώρες που έχουν και ωριαία τιμή Day-ahead και Uplift της ημέρας. Η δεύτερη καλύπτει όλο το αρχείο σας: οι ώρες που λείπουν τιμολογούνται με τον μηνιαίο μέσο ρεύματος και το μέσο Uplift της περιόδου.'],
      ['Μπορώ να αλλάξω το τέλος διαχειριστή;', 'Ναι. Γράψτε το δικό σας τέλος σε €/MWh και πατήστε Υπολογισμός· αλλιώς ισχύει αυτό που έχει ορίσει η Metis.'],
    ],
    budget: [
      ['Τι δείχνει ο προϋπολογισμός;', 'Τι θα κόστιζε η κατανάλωσή σας τα επόμενα χρόνια με τις σημερινές προθεσμιακές τιμές. Παίρνει τη μηνιαία μορφή ενός αποθηκευμένου προφίλ και τιμολογεί κάθε μελλοντικό μήνα.'],
      ['Ποια τιμή χρησιμοποιείται για κάθε μήνα;', 'Το μηνιαίο συμβόλαιο όταν υπάρχει τιμή (έως πέντε μήνες μπροστά), αλλιώς το τρίμηνο, αλλιώς το ημερολογιακό έτος. Για το ρεύμα προστίθενται το μέσο Uplift των τελευταίων 12 μηνών και το τέλος διαχειριστή.'],
      ['Είναι πρόβλεψη;', 'Όχι. Είναι, κατά προσέγγιση, το κόστος που μπορείτε να κλειδώσετε σήμερα. Οι προθεσμιακές τιμές αλλάζουν κάθε μέρα, γι\' αυτό ξανατρέξτε τον πριν από μια απόφαση.'],
    ],
    bills: [
      ['Τι κάνει ο έλεγχος λογαριασμού;', 'Διαβάζει τον λογαριασμό του προμηθευτή σας, ξαναϋπολογίζει τις ρυθμιζόμενες χρεώσεις από την κατανάλωση και την ισχύ του με τα τιμολόγια που τηρεί η Metis και δείχνει τη διαφορά ανά γραμμή.'],
      ['Αποθηκεύεται ο λογαριασμός μου;', 'Το PDF διαβάζεται μέσα στον browser σας και δεν ανεβαίνει πουθενά. Αποθηκεύονται μόνο τα στοιχεία που επιβεβαιώνετε, στη λίστα της εταιρείας σας.'],
      ['Τι είναι το ΜΑΡΚ;', 'Ο μοναδικός αριθμός καταχώρησης που δίνει η ΑΑΔΕ (myDATA) σε κάθε τιμολόγιο. Η σελίδα ελέγχει ότι ο αριθμός στον λογαριασμό έχει σωστή μορφή και σας δίνει τον σύνδεσμο της ΑΑΔΕ από το QR του λογαριασμού, όταν υπάρχει στο PDF. Η επιβεβαίωση στα αρχεία της ΑΑΔΕ απαιτεί πρόσβαση myDATA της ίδιας της εταιρείας.'],
      ['Τα στοιχεία διαβάστηκαν λάθος. Τι κάνω;', 'Οι λογαριασμοί διαφέρουν από προμηθευτή σε προμηθευτή, γι\' αυτό κάθε πεδίο διορθώνεται με το χέρι πριν πατήσετε Έλεγχος.'],
    ],
    signal: [
      ['Τι είναι το σήμα Buy or wait;', 'Μια σύντομη σύσταση των αναλυτών της Metis για ένα προϊόν και έναν ορίζοντα: αγορά τώρα, αναμονή ή κανένα σαφές πλεονέκτημα, μαζί με την αιτιολόγηση.'],
      ['Πώς σχετίζεται με το Buyometer;', 'Η ένδειξη Buyometer στην κορυφή είναι μηχανική: η τιμή του επόμενου έτους έναντι του μέσου όρου 90 ημερών. Τα σήματα από κάτω γράφονται από αναλυτές και σταθμίζουν και τα θεμελιώδη.'],
      ['Είναι επενδυτική συμβουλή;', 'Όχι. Είναι ενδεικτική άποψη για να στηρίξει τη δική σας απόφαση προμήθειας.'],
    ],
    advisory: [
      ['Τι μπορώ να ρωτήσω;', 'Οτιδήποτε αφορά την προμήθεια ενέργειας: μια προσφορά διαγωνισμού ή PPA προς έλεγχο, ένα πλάνο αντιστάθμισης, έναν λογαριασμό που δεν καταλαβαίνετε.'],
      ['Ποιος απαντά και πόσο γρήγορα;', 'Ένας αναλυτής της Metis. Λαμβάνετε email όταν υπάρχει απάντηση και όλη η συνομιλία μένει εδώ.'],
    ],
    sources: [
      ['Από πού προέρχονται τα στοιχεία;', 'Τιμές Day-ahead από το Ελληνικό Χρηματιστήριο Ενέργειας και το ENTSO-E, Imbalance και Uplift από τον ΑΔΜΗΕ, προθεσμιακά και TTF από τις εκκαθαρίσεις του EEX. Ο πίνακας δείχνει την πηγή και την τελευταία ενημέρωση κάθε σειράς.'],
      ['Πόσο συχνά ενημερώνονται;', 'Κάθε μέρα στις 09:00 ώρα Αθήνας. Ο ΑΔΜΗΕ αναθεωρεί τα αρχεία του, γι\' αυτό οι τελευταίες τρεις εβδομάδες ξαναδιαβάζονται καθημερινά.'],
    ],
    team: [
      ['Ποιους μπορώ να προσκαλέσω;', 'Έως τρεις συναδέλφους εκτός από τον διαχειριστή. Οι αναλυτές ανεβάζουν προφίλ και ανοίγουν αιτήματα· οι θεατές βλέπουν τα πάντα και δεν αλλάζουν τίποτα.'],
    ],
  },
};

export default function InfoButton({ page }) {
  const t = useT();
  const ref = useRef();
  const q = QA[t.lang] || QA.en, items = q[page];
  if (!items) return null;
  return (
    <>
      <button type="button" className="ghost icon info-btn" aria-label={q.title} title={q.title} onClick={() => ref.current.showModal()}><Info size={18} /></button>
      <dialog ref={ref} className="qa" onClick={(e) => e.target === ref.current && ref.current.close()}>
        <div className="row"><h2 className="grow">{q.title}</h2><button type="button" className="ghost icon" aria-label={q.close} onClick={() => ref.current.close()}><X size={16} /></button></div>
        {items.map(([question, answer]) => <div key={question} className="qa-item"><h3>{question}</h3><p>{answer}</p></div>)}
      </dialog>
    </>
  );
}
