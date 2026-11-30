"""Match periodic tangents on the hand-keyed resident action curves."""
from bpy_extras import anim_utils


def smooth_seams(action, slot):
    bag = anim_utils.action_get_channelbag_for_slot(action, slot)
    for curve in bag.fcurves:
        keys = list(curve.keyframe_points)
        if len(keys) < 3:
            continue
        first, last = keys[0], keys[-1]
        before, after = keys[-2], keys[1]
        period = last.co.x - first.co.x
        slope = (after.co.y - before.co.y) / (after.co.x - (before.co.x - period))
        # A shared periodic tangent avoids the automatic ease-out / ease-in hitch.
        for key in (first, last):
            key.handle_left_type = key.handle_right_type = 'FREE'
            width = (after.co.x - first.co.x) / 3
            key.handle_left = (key.co.x - width, key.co.y - slope * width)
            key.handle_right = (key.co.x + width, key.co.y + slope * width)
        curve.update()
