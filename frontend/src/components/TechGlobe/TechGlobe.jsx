import { lazy, memo, Suspense } from "react";
import { useMotionPolicy } from "../../hooks/useMotionPolicy";
import { ErrorBoundary } from "../ErrorBoundary/ErrorBoundary";
import TechGlobeFallback from "./TechGlobeFallback";

const TechGlobeWebGL = lazy(() => import("./TechGlobeWebGL"));

/**
 * Skills globe entry. WebGL on full-motion desktop; static chips otherwise.
 */
const TechGlobe = memo(function TechGlobe() {
  const policy = useMotionPolicy();
  if (policy !== "full") {
    return <TechGlobeFallback />;
  }
  return (
    <ErrorBoundary fallback={<TechGlobeFallback />}>
      <Suspense fallback={<TechGlobeFallback />}>
        <TechGlobeWebGL />
      </Suspense>
    </ErrorBoundary>
  );
});

export default TechGlobe;
