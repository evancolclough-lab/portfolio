# Adding portfolio pieces

The Work section is built from `portfolio.json`.

1. Export the piece as a **1080 x 1350 JPG** (about 300-450 KB) and drop it in `assets/`, named `portfolio-27.jpg` (next number up).
2. Add one line to `portfolio.json` (this is also where you write real alt text for screen readers):

   ```json
   { "src": "portfolio-27.jpg", "alt": "Describe the graphic in a sentence" }
   ```

3. For a post made of several images (like the two-image post at #8), use a group:

   ```json
   { "group": [
       { "src": "portfolio-28-1.jpg", "alt": "Photo from the event" },
       { "src": "portfolio-28-2.jpg", "alt": "Quote graphic" }
   ] }
   ```

Order in the file is the order on the site.

**Prefer the old drop-in-a-file way?** Delete `portfolio.json` and the site goes back to
scanning `assets/` for `portfolio-N.ext` / `portfolio-N-M.ext` automatically. It works, but
it makes about 150 probe requests (and red 404 lines in the browser console) on every visit,
which is why the manifest is the default.

Keep images modest: the grid shows them about 480px wide, so huge originals only slow the page down.

---

# The contact form

The form on the site posts to your Google Form, so every message appears in the Form's **Responses** tab
(link it to a Google Sheet there, and turn on "Get email notifications for new responses").

Each box on the site is tied to one Google question by its ID (`name="entry.NNN"` in `index.html`).
**If you add, delete or recreate a question in Google Forms, the site's form must be updated to match** (re-send me the form link and I'll do it).
Keep any question that is *required* in Google as `required` on the site too, or those messages will be silently rejected.

The site can't see whether Google accepted a message (browsers block that), so after any change to the form
send yourself one test message and confirm it shows up in Responses.
