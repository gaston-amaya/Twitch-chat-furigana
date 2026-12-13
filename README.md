# Twitch Chat Furigana

Firefox extension that places Hiragana or Romaji furigana above Japanese Kanji inside Twitch chat. Works offline with standard Twitch chat, VODs, 7TV, BTTV, and FFZ.

![Live Chat Preview](screenshots/live-chat.png)
![Customization Options](screenshots/customization.png)

## Installation

### From Firefox Add-ons (Recommended)

Install directly from the [Firefox Add-ons store](https://addons.mozilla.org/en-US/firefox/addon/twitch-chat-furigana/).

### Manual Install (`.zip`)

If you prefer, you can still load the `.zip` directly in Firefox without building anything:

1. Download [`twitch-chat-furigana.zip`](twitch-chat-furigana.zip) from this repository (click the file, then click **Download raw file**).
2. Open Firefox, type `about:debugging#/runtime/this-firefox` in the address bar, and press Enter.
3. Click **Load Temporary Add-on...**
4. Select `twitch-chat-furigana.zip`.

*(Note: Firefox unloads temporary add-ons when you close the browser, so you'll need to load the `.zip` again on restart. Install from the [Firefox Add-ons store](https://addons.mozilla.org/en-US/firefox/addon/twitch-chat-furigana/) to keep it installed permanently.)*

## Usage

Open any Twitch stream and Kanji in chat will show readings automatically. You can click the extension icon in your toolbar to switch between Hiragana and Romaji, change colors/size, or turn on hover-to-reveal.

## License

[MIT](LICENSE)
