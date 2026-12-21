# QuizBlast Asset Manifest

> **Workflow (§6.1):**
>
> 1. Download files into `frontend/public/assets/<slot>` using the **exact** filenames below, or run `./scripts/fetch-assets.sh` for assets with stable verified URLs (`lottie/fire-streak.json`).
> 2. Check each item's license on download and log attribution in `CREDITS.md`.
> 3. **Never block on missing files:** every UI component and audio trigger in QuizBlast gracefully falls back (CSS/inline geometric shape or silent no-op) if its asset file is not yet present.

## Asset Slots (`frontend/public/assets/…`)

| Downloaded? | Slot (filename in `public/assets/…`) | Used in                       | Search keywords / source                                                                                               |
| :---------: | ------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
|     [ ]     | `lottie/confetti-burst.json`         | correct answer, podium        | LottieFiles: "confetti burst" — https://lottiefiles.com/featured-free-animations                                       |
|     [ ]     | `lottie/confetti-cannon.json`        | podium finale                 | LottieFiles: "confetti cannon", "celebration" — https://lottiefiles.com/featured-free-animations                       |
|     [ ]     | `lottie/check-correct.json`          | player correct screen         | LottieFiles: "success checkmark" — https://lottiefiles.com/featured-free-animations                                    |
|     [ ]     | `lottie/cross-wrong.json`            | player wrong screen           | LottieFiles: "error cross", "wrong" — https://lottiefiles.com/featured-free-animations                                 |
|     [ ]     | `lottie/trophy.json`                 | podium / winner               | LottieFiles: "trophy gold" — https://lottiefiles.com/featured-free-animations                                          |
|     [ ]     | `lottie/crown.json`                  | #1 on leaderboard             | LottieFiles: "crown" — https://lottiefiles.com/featured-free-animations                                                |
|     [ ]     | `lottie/fire-streak.json`            | streak indicator              | Noto animated 🔥 (`1f525`) — https://googlefonts.github.io/noto-emoji-animation/ (`./scripts/fetch-assets.sh`)         |
|     [ ]     | `lottie/loading-dots.json`           | waiting / connecting          | LottieFiles: "loading dots playful" — https://lottiefiles.com/featured-free-animations                                 |
|     [ ]     | `lottie/waiting-lobby.json`          | lobby idle                    | LottieFiles: "waiting", "hourglass", "characters waiting" — https://lottiefiles.com/featured-free-animations           |
|     [ ]     | `lottie/rocket.json`                 | game start                    | LottieFiles: "rocket launch" — https://lottiefiles.com/featured-free-animations                                        |
|     [ ]     | `lottie/clock-tick.json`             | timer decoration              | LottieFiles: "alarm clock", "stopwatch" — https://lottiefiles.com/featured-free-animations                             |
|     [ ]     | `lottie/medal-1.json`                | podium (1st / gold)           | LottieFiles: "gold medal" — https://lottiefiles.com/featured-free-animations                                           |
|     [ ]     | `lottie/medal-2.json`                | podium (2nd / silver)         | LottieFiles: "silver medal" — https://lottiefiles.com/featured-free-animations                                         |
|     [ ]     | `lottie/medal-3.json`                | podium (3rd / bronze)         | LottieFiles: "bronze medal" — https://lottiefiles.com/featured-free-animations                                         |
|     [ ]     | `sfx/join-pop.mp3`                   | player joins lobby            | Kenney Interface Sounds / Pixabay "pop" — https://kenney.nl/assets?q=audio · https://pixabay.com/sound-effects/        |
|     [ ]     | `sfx/whoosh.mp3`                     | question/answers enter        | Pixabay "whoosh" — https://pixabay.com/sound-effects/                                                                  |
|     [ ]     | `sfx/countdown-tick.mp3`             | 3-2-1                         | Kenney Digital Audio "tick/beep" — https://kenney.nl/assets?q=audio                                                    |
|     [ ]     | `sfx/countdown-go.mp3`               | "GO!"                         | Pixabay "game start" — https://pixabay.com/sound-effects/                                                              |
|     [ ]     | `sfx/timer-loop.mp3`                 | last 5 seconds                | Pixabay "clock ticking" — https://pixabay.com/sound-effects/                                                           |
|     [ ]     | `sfx/answer-lock.mp3`                | answer submitted              | Kenney "click/confirm" — https://kenney.nl/assets?q=audio                                                              |
|     [ ]     | `sfx/correct.mp3`                    | correct                       | Pixabay "correct ding" / Mixkit "winning" — https://pixabay.com/sound-effects/ · https://mixkit.co/free-sound-effects/ |
|     [ ]     | `sfx/wrong.mp3`                      | wrong                         | Pixabay "wrong buzzer" — https://pixabay.com/sound-effects/                                                            |
|     [ ]     | `sfx/reveal-drumroll.mp3`            | before leaderboard/podium     | Pixabay "drum roll" — https://pixabay.com/sound-effects/                                                               |
|     [ ]     | `sfx/rank-swap.mp3`                  | leaderboard reorder           | Kenney "slide / swish" — https://kenney.nl/assets?q=audio                                                              |
|     [ ]     | `sfx/fanfare.mp3`                    | podium                        | Pixabay "victory fanfare" — https://pixabay.com/sound-effects/                                                         |
|     [ ]     | `music/lobby-loop.mp3`               | lobby                         | Pixabay Music "upbeat game show" — https://pixabay.com/music/                                                          |
|     [ ]     | `music/question-loop.mp3`            | during questions (low volume) | Pixabay Music "quiz thinking" — https://pixabay.com/music/                                                             |
|     [ ]     | `img/grain.png`                      | global overlay                | Transparent Textures — https://www.transparenttextures.com                                                             |
|     [ ]     | `img/bg-waves.svg`                   | backgrounds (waves)           | Haikei / getwaves.io — https://haikei.app · https://getwaves.io                                                        |
|     [ ]     | `img/bg-blobs.svg`                   | backgrounds (blobs)           | Haikei / Blobmaker — https://haikei.app · https://www.blobmaker.app                                                    |
|     [ ]     | `img/bg-pattern.svg`                 | backgrounds (pattern)         | Hero Patterns / SVG Backgrounds — https://heropatterns.com · https://www.svgbackgrounds.com                            |
|     [ ]     | `img/empty-quizzes.svg`              | empty states (quiz library)   | unDraw / Open Peeps — https://undraw.co · https://www.openpeeps.com                                                    |
|     [ ]     | `img/404.svg`                        | empty states (404 page)       | unDraw / Open Peeps — https://undraw.co · https://www.openpeeps.com                                                    |
