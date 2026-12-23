// Bot checks that answer with a normal page ("One moment, please..."). Such a page is not the website, so it must not be scored.
const WORDS = /just a moment|one moment,? please|attention required|checking (your browser|if the site connection)|verify(ing)? (that )?you are (a )?human|are you (a )?(human|robot)|not a robot|ddos protection|access (is )?denied|request blocked|enable javascript and cookies|لحظة من فضلك|التحقق من أنك (إنسان|لست)/i;

/** Known words in the title, or on a page that has almost no text of its own. */
export function isWall(html) {
  const h = String(html || ''); const title = (/<title[^>]*>([^<]*)/i.exec(h) || [])[1] || ''; if (WORDS.test(title)) return true;
  const text = h.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').trim(); return text.split(/\s+/).length < 120 && WORDS.test(text);
}
