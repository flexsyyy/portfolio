import { createRoot } from "react-dom/client";
import "./base.css";
import "./portfolio/portfolio.css";
import { Portfolio } from "./portfolio/Portfolio";

createRoot(document.getElementById("root")!).render(<Portfolio />);
