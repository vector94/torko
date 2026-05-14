import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import Overview from "./pages/Overview";
import Heatmap from "./pages/Heatmap";
import Drilldown from "./pages/Drilldown";
import Trends from "./pages/Trends";
// import RiskScore from "./pages/RiskScore";
import Structure from "./pages/Structure";
import Correlation from "./pages/Correlation";
import Packages from "./pages/Packages";
// import Stats from "./pages/Stats";
import ModuleStats from "./pages/ModuleStats";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="project/:projectId" element={<Overview />} />
          <Route path="project/:projectId/structure" element={<Structure />} />
          <Route path="project/:projectId/heatmap" element={<Heatmap />} />
          <Route path="project/:projectId/heatmap/:module" element={<Drilldown />} />
          <Route path="project/:projectId/trends" element={<Trends />} />
          {/* <Route path="project/:projectId/risk" element={<RiskScore />} /> */}
          <Route path="project/:projectId/correlation" element={<Correlation />} />
          <Route path="project/:projectId/packages" element={<Packages />} />
          {/* <Route path="project/:projectId/stats" element={<Stats />} /> */}
          <Route path="project/:projectId/module-stats" element={<ModuleStats />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
