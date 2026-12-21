#!/usr/bin/env bash
set -euo pipefail

# QuizBlast optional asset downloader (see project.md §6 & ASSETS.md)
# Downloads ONLY assets with stable, verified direct URLs (Google Noto Emoji Animation, CC BY 4.0).
# All remaining slots require human selection/license review on LottieFiles, Kenney, Pixabay, etc.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ASSETS_DIR="${ROOT_DIR}/frontend/public/assets"

mkdir -p "${ASSETS_DIR}/lottie" "${ASSETS_DIR}/sfx" "${ASSETS_DIR}/music" "${ASSETS_DIR}/img" "${ASSETS_DIR}/fonts"

echo "Fetching verified Noto Emoji Animation Lottie assets..."

# Verified HTTP 200: Google Noto Animated Emoji - Fire (U+1F525), CC BY 4.0
curl -fsSL \
  "https://fonts.gstatic.com/s/e/notoemoji/latest/1f525/lottie.json" \
  -o "${ASSETS_DIR}/lottie/fire-streak.json"
echo "  [OK] lottie/fire-streak.json (Noto Emoji Animation 1f525, CC BY 4.0)"

# ------------------------------------------------------------------------------
# TODO: Manual downloads - place files in frontend/public/assets/ and log in CREDITS.md
# ------------------------------------------------------------------------------
# Lottie animations (https://lottiefiles.com/featured-free-animations or https://iconscout.com/lottie-animations):
#   TODO: lottie/confetti-burst.json    (search: "confetti burst")
#   TODO: lottie/confetti-cannon.json   (search: "confetti cannon", "celebration")
#   TODO: lottie/check-correct.json     (search: "success checkmark")
#   TODO: lottie/cross-wrong.json       (search: "error cross", "wrong")
#   TODO: lottie/trophy.json            (search: "trophy gold")
#   TODO: lottie/crown.json             (search: "crown")
#   TODO: lottie/loading-dots.json      (search: "loading dots playful")
#   TODO: lottie/waiting-lobby.json     (search: "waiting", "hourglass", "characters waiting")
#   TODO: lottie/rocket.json            (search: "rocket launch")
#   TODO: lottie/clock-tick.json        (search: "alarm clock", "stopwatch")
#   TODO: lottie/medal-1.json           (search: "gold medal")
#   TODO: lottie/medal-2.json           (search: "silver medal")
#   TODO: lottie/medal-3.json           (search: "bronze medal")
#
# Sound effects (https://kenney.nl/assets?q=audio [CC0], https://pixabay.com/sound-effects/, https://mixkit.co/free-sound-effects/):
#   TODO: sfx/join-pop.mp3              (Kenney Interface Sounds / Pixabay "pop")
#   TODO: sfx/whoosh.mp3                (Pixabay "whoosh")
#   TODO: sfx/countdown-tick.mp3        (Kenney Digital Audio "tick/beep")
#   TODO: sfx/countdown-go.mp3          (Pixabay "game start")
#   TODO: sfx/timer-loop.mp3            (Pixabay "clock ticking")
#   TODO: sfx/answer-lock.mp3           (Kenney "click/confirm")
#   TODO: sfx/correct.mp3               (Pixabay "correct ding" / Mixkit "winning")
#   TODO: sfx/wrong.mp3                 (Pixabay "wrong buzzer")
#   TODO: sfx/reveal-drumroll.mp3       (Pixabay "drum roll")
#   TODO: sfx/rank-swap.mp3             (Kenney "slide / swish")
#   TODO: sfx/fanfare.mp3               (Pixabay "victory fanfare")
#
# Music loops (https://pixabay.com/music/ or https://incompetech.com [CC BY]):
#   TODO: music/lobby-loop.mp3          (Pixabay Music "upbeat game show", <=2MB)
#   TODO: music/question-loop.mp3       (Pixabay Music "quiz thinking", <=2MB)
#
# Backgrounds, textures & empty states:
#   TODO: img/grain.png                 (https://www.transparenttextures.com)
#   TODO: img/bg-waves.svg              (https://haikei.app or https://getwaves.io)
#   TODO: img/bg-blobs.svg              (https://haikei.app or https://www.blobmaker.app)
#   TODO: img/bg-pattern.svg            (https://heropatterns.com or https://www.svgbackgrounds.com)
#   TODO: img/empty-quizzes.svg         (https://undraw.co or https://www.openpeeps.com)
#   TODO: img/404.svg                   (https://undraw.co or https://www.openpeeps.com)

echo "Done. See ASSETS.md for remaining manual slots."
