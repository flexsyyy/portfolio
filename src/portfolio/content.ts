/**
 * Everything the site says lives here. Edit this file to change the copy,
 * projects, experience, skills and links; nothing else needs touching.
 * Content is taken from Talib's resume and github.com/flexsyyy. No project is
 * deployed, so `repoUrl` is set only where a matching public repo exists.
 */
export type Project = {
  slug: string;
  title: string;
  year: string;
  summary: string;
  details: string;
  tags: string[];
  liveUrl?: string;
  repoUrl?: string;
};

export type Role = { role: string; company: string; start: string; end: string; points: string[] };
export type SkillGroup = { category: string; items: string[] };

export const content = {
  name: "Talib",
  tagline: "AI engineer building agentic, voice and RAG systems that hold up in production",
  email: "aqeeb.talib@gmail.com",
  socials: [
    { label: "GitHub", url: "https://github.com/flexsyyy" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/syed-aqeeb-talib" },
  ],
  projects: [
    {
      slug: "alphaweb",
      title: "AlphaWeb",
      year: "2026",
      summary: "AI-driven cybersecurity automation with 25 Docker-isolated security tools.",
      details:
        "Covers reconnaissance, enumeration, vulnerability scanning and exploitation workflows. Multi-language SAST (Bandit, ESLint, pattern analysis) maps findings to CWEs with remediation guidance. A DAG-based orchestration engine, driven by a locally hosted LLM (AlphaLLM), picks tools by confidence, and results export as downloadable assessment reports.",
      tags: ["Python", "Docker", "LLM"],
    },
    {
      slug: "ragify",
      title: "RAGify",
      year: "2025",
      summary: "A private, fully offline multimodal RAG system for multi-document Q&A.",
      details:
        "Built on LangChain, React, bge-m3 and Supabase for document storage and semantic indexing. OCR for handwriting uses CRAFT and TrOCR, with CrossEncoder re-ranking for retrieval accuracy. Chunking strategies, embedding management and caching keep inference fast, and conversational memory with metadata-aware retrieval holds context across documents.",
      tags: ["LangChain", "LLaMA", "TrOCR", "Supabase"],
      repoUrl: "https://github.com/flexsyyy/RAGify",
    },
    {
      slug: "diagnonet",
      title: "DiagnoNet",
      year: "2025",
      summary: "A multi-agent medical AI pipeline for vitals, symptoms and chest X-rays.",
      details:
        "Separate agents analyse vitals, evaluate symptoms and read X-rays. DenseNet121 with GradCAM makes the imaging predictions explainable, and LLaMA-based reasoning turns the results into structured clinical summaries.",
      tags: ["RandomForest", "DenseNet121", "GradCAM"],
      repoUrl: "https://github.com/flexsyyy/Diagnonet",
    },
    {
      slug: "prisma",
      title: "PRISMA",
      year: "2025",
      summary: "Hackathon-winning supply-chain intelligence for demand forecasting and procurement.",
      details:
        "XGBoost and Scikit-learn forecast material demand and optimise procurement. A modular FastAPI backend pulls live commodity prices, weather and economic indicators from external REST APIs, and Ollama-based reasoning produces explainable procurement recommendations and inventory risk assessments.",
      tags: ["Python", "FastAPI", "XGBoost", "Ollama"],
      repoUrl: "https://github.com/MohammedAbrar2004/Prisma",
    },
    {
      slug: "bizledger",
      title: "BizLedger",
      year: "2025",
      summary: "A bilingual voice-based ledger that turns speech into structured financial records.",
      details:
        "Whisper ASR feeds an MCP-inspired pipeline that converts speech into structured records and SQL-based storage. Smart transaction categorisation, backend APIs and a responsive frontend handle expense tracking and analysis.",
      tags: ["Whisper", "FastAPI", "SQLite"],
      repoUrl: "https://github.com/flexsyyy/BizLedger",
    },
    {
      slug: "mush-the-room",
      title: "Mush-The-Room",
      year: "2025",
      summary: "Precision environment monitoring for mushroom farming, from IoT sensors to ML.",
      details:
        "An AgroTech platform that combines IoT sensors with manual data collection to monitor growing conditions in real time. An ML prediction system flags contamination risks and yield-related issues using historical and live environmental data.",
      tags: ["React", "IoT", "Machine Learning"],
      repoUrl: "https://github.com/flexsyyy/Mush-the-room",
    },
    {
      slug: "smart-cafe",
      title: "Smart Café Reservations",
      year: "2025",
      summary: "Automated café bookings through conversational AI and event-driven workflows.",
      details:
        "Reservation workflows are orchestrated with n8n, with conversational booking through Vapi and real-time storage in Firebase over webhook pipelines. Built to handle peak traffic and to give the café operational analytics and reservation management.",
      tags: ["Vapi", "n8n", "Firebase", "Webhooks"],
    },
  ] as Project[],
  experience: [
    {
      role: "AI Summer Intern",
      company: "IBM CSRbox",
      start: "2024",
      end: "2024",
      points: [
        "Built conversational AI with IBM Watson Assistant and NLP pipelines for sustainability-focused applications.",
        "Designed intent classification, dialog orchestration and backend integrations for production-ready systems.",
      ],
    },
    {
      role: "Junior AI Intern",
      company: "Artmac Soft",
      start: "2025",
      end: "2025",
      points: [
        "Developed cloud-based AI proofs of concept for predictive modelling, analytics and interactive visualisation.",
        "Integrated Google Cloud Looker and data pipelines for large-scale analysis and dashboard reporting.",
      ],
    },
    {
      role: "Associate AI Engineer",
      company: "Soapbox Cloud",
      start: "May 2026",
      end: "now",
      points: [
        "Built LLM document summarisation and Q&A with vector search and RAG for an enterprise EHS compliance platform.",
        "Built LiveKit voice AI with STT/TTS, including a voice agent inside Oracle APEX for hands-free workflows.",
        "Designing LLM evaluation harnesses and multi-agent eval systems, and leading AI features from spec to delivery.",
      ],
    },
  ] as Role[],
  skills: [
    { category: "Languages", items: ["Python", "SQL", "JavaScript", "C", "Java"] },
    { category: "ML & data", items: ["PyTorch", "TensorFlow", "Scikit-learn", "Transformers", "NLP", "Pandas"] },
    { category: "LLM & voice AI", items: ["LangChain", "LangGraph", "RAG", "MCP", "LLM evals", "LiveKit", "Whisper"] },
    { category: "Backend", items: ["FastAPI", "Node.js", "Django", "Oracle APEX", "Docker"] },
    { category: "Data & cloud", items: ["PostgreSQL", "Supabase", "Firebase", "Vertex AI", "Azure"] },
  ] as SkillGroup[],
};
