import { Navigate, useLocation } from "react-router-dom";
import { useUser } from "../../services/context/UserContext";
import { canAccessPath, getDefaultDashboardPath } from "../../config/accessControl";
import ForbiddenPage from "../../pages/ForbiddenPage";
import useOfferApproverAccess from "../../hooks/useOfferApproverAccess";

const PUBLIC_PATHS = [
  "/",
  "/login",
  "/online-assessment",
  "/public-assessment",
  "/apply",
  "/public/talent-pool/apply",
  "/public/interview-date",
  "/public/offer-response",
  "/public/nho-schedule-response",
  "/public/candidate-experience-survey",
  "/recruitment/candidate-experience/survey",
  "/recruitment/talent-pool/apply",
];

function isPublicPath(pathname = "") {
  return PUBLIC_PATHS.some((path) => {
    if (path === "/") return pathname === "/";
    return pathname === path || pathname.startsWith(`${path}/`);
  });
}

export default function ProtectedRoute({ children }) {
  const { user, loading, isSwitchingRole = false } = useUser() || {};
  const location = useLocation();
  const isOfferPath = location.pathname === "/recruitment/offers" ||
    location.pathname.startsWith("/recruitment/offers/");
  const standardAccess = canAccessPath(user, location.pathname);
  const { canAccessOffers, loading: checkingOfferAccess } = useOfferApproverAccess(
    user,
    !loading && !isSwitchingRole && isOfferPath && !standardAccess,
  );

  if (isPublicPath(location.pathname)) {
    return children;
  }

  if (loading || isSwitchingRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sibs-tertiary-10 font-jakarta">
        <div className="rounded-xl border border-sibs-tertiary-9 bg-white px-5 py-4 text-sm font-semibold text-sibs-primary-1 shadow-sm">
          {isSwitchingRole ? "Switching workspace..." : "Loading..."}
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (checkingOfferAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-sibs-tertiary-10 font-jakarta">
        <div className="rounded-xl border border-sibs-tertiary-9 bg-white px-5 py-4 text-sm font-semibold text-sibs-primary-1 shadow-sm">
          Checking offer approval access...
        </div>
      </div>
    );
  }

  const allowed = standardAccess || (isOfferPath && canAccessOffers);

  if (!allowed) {
    // For root or generic dashboard landing, redirect smoothly to authorized dashboard
    if (location.pathname === "/" || location.pathname === "/dashboard") {
      return (
        <Navigate
          to={getDefaultDashboardPath(user)}
          replace
        />
      );
    }

    // For specific deep links/pages where access is forbidden, render branded 403 page
    return <ForbiddenPage attemptedPath={location.pathname} />;
  }

  return children;
}
