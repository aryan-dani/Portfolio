import { lazy, memo, Suspense, useCallback, useEffect, useState } from "react";
import Header from "../Header/Header";
import Footer from "../Footer/Footer";
import ScrollProgress from "../ScrollProgress/ScrollProgress";
import FloatingDock from "../FloatingDock/FloatingDock";
import ShortcutsOverlay from "../ShortcutsOverlay/ShortcutsOverlay";
import OnboardingHint from "../OnboardingHint/OnboardingHint";
import InstallPrompt from "../InstallPrompt/InstallPrompt";
import CrtExitBanner from "../CrtExitBanner/CrtExitBanner";
import { useKeyboardNav } from "../../hooks/useKeyboardNav";
import { TOGGLE_CREW_SWARM_EVENT } from "../../data/swarmCrew";
import {
  markPendingCrewLaunch,
  isCrewListenerReady,
  setVisitorPointer,
} from "../../utils/pointerBridge";
const CommandPalette = lazy(() => import("../CommandPalette/CommandPalette"));
const CrewCompanion = lazy(() => import("../Swarm/CrewCompanion"));

const Layout = memo(function Layout({ children }) {
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteMounted, setPaletteMounted] = useState(false);
  const [crewMounted, setCrewMounted] = useState(false);
  const showShortcuts = useCallback(() => setShortcutsOpen(true), []);
  useKeyboardNav({ onShowShortcuts: showShortcuts });

  useEffect(() => {
    const mountPalette = () => setPaletteMounted(true);
    const mountCrew = () => {
      setCrewMounted(true);
    };

    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey || event.altKey) && event.code === "KeyK") {
        mountPalette();
      }
      if (event.ctrlKey && event.altKey && event.code === "KeyS") {
        if (!isCrewListenerReady()) markPendingCrewLaunch();
        mountCrew();
      }
    };

    const onCrewDemand = (event) => {
      if (!isCrewListenerReady() && event?.detail?.active !== false) {
        markPendingCrewLaunch();
      }
      mountCrew();
    };

    const onDoubleClick = (event) => {
      if (event.target?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      setVisitorPointer({ x: event.clientX, y: event.clientY, active: true });
      if (!isCrewListenerReady()) {
        markPendingCrewLaunch();
        mountCrew();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("dblclick", onDoubleClick);
    window.addEventListener(TOGGLE_CREW_SWARM_EVENT, onCrewDemand);

    const idle = window.requestIdleCallback || ((cb) => window.setTimeout(cb, 2500));
    const handle = idle(() => {
      mountPalette();
      mountCrew();
    });

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("dblclick", onDoubleClick);
      window.removeEventListener(TOGGLE_CREW_SWARM_EVENT, onCrewDemand);
      if (window.cancelIdleCallback) {
        window.cancelIdleCallback(handle);
      } else {
        window.clearTimeout(handle);
      }
    };
  }, []);

  return (
    <div className="bg-background text-on-background min-h-screen flex flex-col font-body-md overflow-x-clip selection:bg-primary-container selection:text-black">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100000] focus:border-4 focus:border-outline focus:bg-primary-container focus:px-4 focus:py-3 focus:font-label-bold focus:uppercase focus:text-on-primary-container focus:shadow-[4px_4px_0_var(--shadow-color)]"
      >
        Skip to main content
      </a>
      <ScrollProgress />
      <Header />
      <main id="main-content" className="grow w-full max-w-[1440px] mx-auto px-4 md:px-8 py-8 md:py-10 pb-24 md:pb-28 flex flex-col gap-12 md:gap-section-gap relative z-10 mt-6 md:mt-0">
        {children}
      </main>
      <Footer />
      <FloatingDock />
      {paletteMounted && (
        <Suspense fallback={null}>
          <CommandPalette />
        </Suspense>
      )}
      {crewMounted && (
        <Suspense fallback={null}>
          <CrewCompanion />
        </Suspense>
      )}
      <OnboardingHint />
      <InstallPrompt />
      <CrtExitBanner />
      <ShortcutsOverlay isOpen={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
});

export default Layout;
