import { memo } from "react";
import { SWARM_CREW } from "../../data/swarmCrew";

/**
 * Shared DOM sprites for Aryan's 4-cursor multiplayer crew (Pointer Arrow, Origami Plane,
 * and expandable Figma-style chat pill). All transforms/text are mutated via refs inside RAF.
 */
const CrewCursorSprites = memo(function CrewCursorSprites({
  zIndex,
  nodeClassName = "",
  cursorRefs,
  pointerRefs,
  planeRefs,
  pillRefs,
  chatRefs,
}) {
  return SWARM_CREW.map((agent, index) => (
    <div
      key={agent.id}
      ref={(el) => {
        cursorRefs.current[index] = el;
      }}
      className={`fixed top-0 left-0 pointer-events-none will-change-transform ${nodeClassName}`.trim()}
      style={{ zIndex, opacity: 0, transform: "translate3d(-120px, -120px, 0)" }}
      aria-hidden="true"
    >
      <div
        ref={(el) => {
          pointerRefs.current[index] = el;
        }}
        style={{ transformOrigin: "2px 2px" }}
      >
        <svg width="20" height="22" viewBox="0 0 20 22" className="drop-shadow-[2px_2px_0_rgba(0,0,0,0.4)]">
          <path
            d="M2 2 L2 18 L6.8 13.8 L15.5 13.8 Z"
            fill="var(--swarm-accent, #1d4ed8)"
            stroke="#f8f7f4"
            strokeWidth="1.8"
            strokeLinejoin="miter"
          />
        </svg>
      </div>

      <div
        ref={(el) => {
          planeRefs.current[index] = el;
        }}
        style={{ display: "none", transformOrigin: "12px 12px", transform: "translate(-12px, -12px)" }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" className="drop-shadow-[2px_2px_0_rgba(0,0,0,0.4)]">
          <path
            d="M2 12 L22 3 L14 21 L11 13 Z"
            fill="#f8f7f4"
            stroke="var(--swarm-accent, #1d4ed8)"
            strokeWidth="2"
            strokeLinejoin="miter"
          />
          <path d="M11 13 L22 3" fill="none" stroke="var(--swarm-accent, #1d4ed8)" strokeWidth="2" />
        </svg>
      </div>

      <div
        ref={(el) => {
          pillRefs.current[index] = el;
        }}
        className="swarm-agent-pill"
      >
        <span className="swarm-agent-pill__name">{agent.label}</span>
        <span
          ref={(el) => {
            chatRefs.current[index] = el;
          }}
          className="swarm-agent-pill__chat"
        />
      </div>
    </div>
  ));
});

export default CrewCursorSprites;
