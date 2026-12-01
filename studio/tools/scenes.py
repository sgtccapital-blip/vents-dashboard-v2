"""Detección de planos con PySceneDetect (ContentDetector).

Uso: .venv-tools/bin/python -I tools/scenes.py <video> [umbral=27]
Imprime una línea JSON: {"cuts": [s...], "scenes": [[inicio, fin], ...], "fps": n}
"""
import json
import sys

from scenedetect import ContentDetector, SceneManager, open_video


def main() -> None:
    path = sys.argv[1]
    threshold = float(sys.argv[2]) if len(sys.argv) > 2 else 27.0
    video = open_video(path)
    manager = SceneManager()
    manager.add_detector(ContentDetector(threshold=threshold, min_scene_len=8))
    manager.detect_scenes(video, show_progress=False)
    scenes = manager.get_scene_list()
    out = {
        "fps": float(video.frame_rate),
        "scenes": [[round(a.seconds, 3), round(b.seconds, 3)] for a, b in scenes],
        "cuts": [round(a.seconds, 3) for a, _ in scenes[1:]],
    }
    print(json.dumps(out))


if __name__ == "__main__":
    main()
