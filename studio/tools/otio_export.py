"""Convierte el timeline del Creative Studio en un .otio válido (OpenTimelineIO).

Uso: .venv-tools/bin/python -I tools/otio_export.py <timeline.json> <salida.otio>

Entrada (JSON):
{
  "name": "...", "fps": 30, "width": 1080, "height": 1920,
  "video": [{"name", "path", "in", "out", "transition": {"name", "duration"} | null, "metadata": {}}],
  "overlays": [{"name", "path", "start", "duration"}],
  "audio": [{"name", "path", "start", "in", "out"}]
}
Imprime una línea JSON con el resumen leído de vuelta del archivo escrito (para verificarlo).
"""
import json
import os
import sys

import opentimelineio as otio


def rt(seconds: float, fps: float) -> otio.opentime.RationalTime:
    return otio.opentime.RationalTime(round(seconds * fps), fps)


def clip(name: str, path: str, start: float, dur: float, fps: float, metadata=None) -> otio.schema.Clip:
    ref = otio.schema.ExternalReference(target_url=f"file://{os.path.abspath(path)}")
    return otio.schema.Clip(
        name=name,
        media_reference=ref,
        source_range=otio.opentime.TimeRange(rt(start, fps), rt(dur, fps)),
        metadata={"arrive": metadata or {}},
    )


def main() -> None:
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    fps = float(spec.get("fps", 30))
    tl = otio.schema.Timeline(name=spec.get("name", "ARRIVE"))
    tl.metadata["arrive"] = {"width": spec.get("width"), "height": spec.get("height")}

    v1 = otio.schema.Track(name="V1 Montaje", kind=otio.schema.TrackKind.Video)
    for i, c in enumerate(spec.get("video", [])):
        tr = c.get("transition")
        if i > 0 and tr and tr.get("duration", 0) > 0:
            half = rt(tr["duration"] / 2, fps)
            v1.append(otio.schema.Transition(name=tr.get("name", "dissolve"), transition_type=otio.schema.TransitionTypes.SMPTE_Dissolve, in_offset=half, out_offset=half))
        v1.append(clip(c["name"], c["path"], c["in"], c["out"] - c["in"], fps, c.get("metadata")))
    tl.tracks.append(v1)

    if spec.get("overlays"):
        v2 = otio.schema.Track(name="V2 Motion graphics", kind=otio.schema.TrackKind.Video)
        cursor = 0.0
        for o in sorted(spec["overlays"], key=lambda x: x["start"]):
            if o["start"] > cursor:
                v2.append(otio.schema.Gap(source_range=otio.opentime.TimeRange(rt(0, fps), rt(o["start"] - cursor, fps))))
            v2.append(clip(o["name"], o["path"], 0, o["duration"], fps))
            cursor = o["start"] + o["duration"]
        tl.tracks.append(v2)

    for idx, a in enumerate(spec.get("audio", [])):
        track = otio.schema.Track(name=f"A{idx + 1} {a['name']}", kind=otio.schema.TrackKind.Audio)
        if a.get("start", 0) > 0:
            track.append(otio.schema.Gap(source_range=otio.opentime.TimeRange(rt(0, fps), rt(a["start"], fps))))
        track.append(clip(a["name"], a["path"], a.get("in", 0), a["out"] - a.get("in", 0), fps))
        tl.tracks.append(track)

    otio.adapters.write_to_file(tl, out)
    back = otio.adapters.read_from_file(out)
    print(json.dumps({
        "ok": True,
        "tracks": [{"name": t.name, "kind": t.kind, "items": len(t)} for t in back.tracks],
        "duration": back.duration().to_seconds(),
        "otio": otio.__version__,
    }))


if __name__ == "__main__":
    main()
