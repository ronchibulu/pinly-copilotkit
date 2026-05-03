"""Pinly agent state.

CopilotKitState already provides `messages` and the `copilotkit` subfield
(holding action schemas + readable values from the frontend). We don't need
extra state — the map is the visualization.
"""
from copilotkit import CopilotKitState


class PinlyState(CopilotKitState):
    pass
