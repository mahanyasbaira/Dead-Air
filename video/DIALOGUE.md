# Demo video: dialogue

The Main cut is a conversation between two invented people: **Maya**, a new resident assistant the night before her
first duty shift, and **Theo**, a second-year RA who built the kit. Every scenario, name and room is fictional.
Voices: Dia-1.6B by Nari Labs (Apache-2.0), generated on the GPU server with one reference take so Theo and Maya keep the same voices; best take per scene chosen by a Whisper transcript match and a pitch check. Music and sound effects are synthesized from scratch by `audio/synth.py`.
The lines live in `gpu/dialogue-lines.json`; `npm run narration` times them onto the edit and writes the captions.

| Shot | Who | Line |
|---|---|---|
| 1 | Maya | So, Friday's my first duty night. Alone. And honestly? I'm kind of freaking out. |
| 2 | Theo | Everyone misses something their first night. The worst part is, you only find out the next morning. |
| 2 | Maya | Great. Very comforting. |
| 3 | Theo | So practise it first. This is Night Desk. A whole duty night, on your phone, in about ten minutes. |
| 3 | Maya | Okay. Priya in 204 says the music in 206 is loud again. |
| 3 | Theo | Every choice costs minutes. Read her text, answer the floor chat, walk up to 206. |
| 3 | Maya | Wait. I missed one. Something came in at 11:24. |
| 3 | Theo | While you were at 206. The replay shows what had actually reached you when you chose. Not what you know now. |
| 3 | Maya | So I didn't ignore it. It just never got to me. |
| 4 | Maya | And the other one? |
| 4 | Theo | Dead Air. Same kit, different drill. Two people, and the only thing connecting them is sound. |
| 4 | Maya | Wait, the phone actually plays the message? |
| 4 | Theo | As tones. Talk over each other and both messages get garbled. So you learn to read it back. |
| 5 | Maya | How is that the same thing as Night Desk? |
| 5 | Theo | One kit underneath. Write a brief. Who's there, what happens, what you can choose. And you get a new drill. |
| 6 | Maya | You built all of this? |
| 6 | Theo | With Kiro. Specs said what to build. Property tests threw hundreds of random nights at it. |
| 6 | Theo | And a hook wouldn't let anyone call a task done until the tests passed. |
| 6 | Maya | Even you? |
| 6 | Theo | Especially me. |
| 6 | Maya | So what am I looking at? |
| 6 | Theo | The real project. Every spec task Kiro finished, and the hook that checked it before it could say done. |
| 6 | Theo | And this test plays your night with 200 random seeds. Every single time, exactly one message gets lost. The one you just missed. |
| 7 | Maya | Twelve hundred tests? |
| 7 | Theo | 1,277. And it still works with the Wi-Fi off. |
| 7 | Theo | It's free, there's no login, and a whole group of new RAs can get the exact same night. |
| 8 | Maya | Okay. I'm doing the guided night tonight. |
| 8 | Theo | Hindsight. Links are below. |
