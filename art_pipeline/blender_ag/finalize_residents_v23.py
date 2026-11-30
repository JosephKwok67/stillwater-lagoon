"""Polish saved resident loops, verify every seam, save and export reviewed assets."""
import json
import runpy
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(ROOT / '.agents/skills/blender-animation/scripts'))
from resident_animation_seams import smooth_seams
from loop_check import run as loop_check

for tag in ('exchange', 'mayor', 'harbormaster', 'chef'):
    name = 'npc_' + tag
    source = ROOT / 'art_pipeline/blender' / (name + '_v23.blend')
    bpy.ops.wm.open_mainfile(filepath=str(source))
    rig = bpy.data.objects['Rig_' + name]
    checks = []
    for clip in ('Idle', 'Walk', 'Wave', 'Talk'):
        action = bpy.data.actions[clip]
        rig.animation_data.action = action
        smooth_seams(action, rig.animation_data.action_slot)
        check = loop_check(object=rig.name, action=clip)
        assert check['loops'] and not check['hitches'], check
        checks.append(check)
    rig.animation_data.action = None
    for bone in rig.pose.bones:
        bone.rotation_euler = (0, 0, 0)
    bpy.context.scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
    out = ROOT / 'art_pipeline/staging/v23_residents' / tag / 'rig_and_loops.json'
    report = json.loads(out.read_text())
    report['loops'] = checks
    out.write_text(json.dumps(report, indent=2), encoding='utf-8')
    sys.argv = ['finalize_residents_v23.py', '--', tag]
    runpy.run_path(str(ROOT / 'art_pipeline/blender_ag/export_resident_v23.py'), run_name='__main__')
    print('SEAMS_VERIFIED', tag, flush=True)
