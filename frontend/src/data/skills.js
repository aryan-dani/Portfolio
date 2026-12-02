// Every skill has a unique `id` used for cross-linking with projects.
// `projectIds` reference the `id` field in projects.js for bidirectional linking.
import { projects } from "./projects";

export const skills = {
  webdev: [
    {
      id: "html5",
      name: "HTML5",
      icon: "FaHtml5",
      level: 82,
      description:
        "Semantic HTML5 markup, accessibility standards, and modern web structure used across every web project - from SPAs to static pages.",
      projectIds: [1, 7, 8, 12, 13, 14, 16, 18, 19, 20, 21],
    },
    {
      id: "css3",
      name: "CSS3",
      icon: "FaCss3Alt",
      level: 80,
      description:
        "Advanced CSS animations, Grid/Flexbox layouts, custom masks, and responsive design. Styled this portfolio's neo-brutalist design system and CSI MIT-WPU's Swiss layout.",
      projectIds: [1, 7, 8, 12, 13, 14, 16, 18, 19, 20, 21],
    },
    {
      id: "sass",
      name: "SASS/SCSS",
      icon: "FaSass",
      level: 62,
      description:
        "Modular, maintainable CSS with variables, mixins, nesting, and inheritance - primarily used for this portfolio's component styles.",
      projectIds: [1, 7, 8, 12, 13, 14],
    },
    {
      id: "javascript",
      name: "JavaScript",
      icon: "FaJs",
      level: 75,
      description:
        "Core language across web projects, RAF animation loops, and interactive canvas systems. ES6+ features, async/await, DOM engineering, and event-driven architecture.",
      projectIds: [1, 7, 8, 12, 13, 14, 16, 17, 18, 19, 20, 21],
    },
    {
      id: "typescript",
      name: "TypeScript",
      icon: "SiTypescript",
      level: 69,
      description:
        "Type-safe development with interfaces, Zod validation, and strict server/client schemas across CSI MIT-WPU's R&I portal, The Fourth Clover, Samiksha, Swiggy Nexus, and Prism.",
      projectIds: [1, 4, 13, 16, 17, 18, 19, 20, 21],
    },
    {
      id: "react",
      name: "React",
      icon: "FaReact",
      level: 74,
      description:
        "Primary frontend library - React 18/19 hooks, custom animation schedulers, portals, and modular architecture powering CSI MIT-WPU, The Fourth Clover, Samiksha, and 9+ shipped builds.",
      projectIds: [1, 2, 4, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21],
    },    {
      id: "nextjs",
      name: "Next.js",
      icon: "SiNextdotjs",
      level: 65,
      description:
        "Full-stack React framework with App Router, server components, API routes, and SSR. Powers The Fourth Clover, Utility, The Shadow Instructor, Siya's Portfolio, and Swiggy Nexus.",
      projectIds: [1, 10, 13, 18, 20],
    },
    {
      id: "angular",
      name: "Angular",
      icon: "FaAngular",
      level: 38,
      description:
        "Component-based SPAs with Angular - services, routing, and reactive forms. Used for the Threat Detection System frontend.",
      projectIds: [5],
    },
    {
      id: "vite",
      name: "Vite",
      icon: "SiVite",
      level: 69,
      description:
        "Modern build tool with custom Vite plugins, prerender pipelines, and fast HMR. Powers this portfolio, CSI MIT-WPU, Democrazy, Ishani, Samiksha, and Prism.",
      projectIds: [12, 14, 16, 17, 19, 21],
    },
    {
      id: "tailwind",
      name: "Tailwind CSS",
      icon: "SiTailwindcss",
      level: 72,
      description:
        "Utility-first CSS framework (v3/v4) with design tokens for rapid, cohesive UI systems across CSI MIT-WPU, The Fourth Clover, Utility, Swiggy Nexus, and client builds.",
      projectIds: [1, 13, 18, 20, 21],
    },
    {
      id: "motion",
      name: "Motion & WAAPI",
      icon: "SiFramer",
      level: 67,
      description:
        "Framer Motion / Motion springs, Lenis smooth scroll orchestration, Web Animations API, and RAF physics powering multiplayer cursor swarms on CSI MIT-WPU and this portfolio.",
      projectIds: [21, 20, 18, 13],
    },
    {
      id: "nodejs",
      name: "Node.js",
      icon: "FaNodeJs",
      level: 62,
      description:
        "Server-side JavaScript runtime for APIs, build-time SEO prerendering scripts, automated indexing hooks, and serverless endpoints.",
      projectIds: [7, 12, 21],
    },
    {
      id: "fastapi",
      name: "FastAPI",
      icon: "SiFastapi",
      level: 68,
      description:
        "High-performance async Python APIs with auto-generated OpenAPI docs. Backend for DebateBot, North-Star, Shadow Instructor, Arbiter, Ishani, Swiggy Nexus, and Prism.",
      projectIds: [2, 4, 10, 11, 14, 18, 19],
    },
    {
      id: "flask",
      name: "Flask",
      icon: "SiFlask",
      level: 52,
      description:
        "Lightweight Python web framework for building REST APIs. Powers PosePro's real-time pose analysis backend.",
      projectIds: [3],
    },
    {
      id: "supabase",
      name: "Supabase",
      icon: "SiSupabase",
      level: 65,
      description:
        "PostgreSQL database, SSR auth, row-level security, migrations, and storage. Powers the CSI MIT-WPU R&I Wing portal and The Fourth Clover.",
      projectIds: [1, 21],
    },
    {
      id: "postgresql",
      name: "PostgreSQL",
      icon: "SiPostgresql",
      level: 60,
      description:
        "Relational schemas, migrations, row-level security policies, and structured queries via Supabase in CSI MIT-WPU's R&I portal and Swiggy Nexus.",
      projectIds: [21, 1, 18],
    },
    {
      id: "firebase",
      name: "Firebase",
      icon: "SiFirebase",
      level: 48,
      description:
        "Google's app platform for auth (Google Sign-In) and Firestore real-time database. Powers Utility's sign-in and Democrazy's progress tracking.",
      projectIds: [12, 13],
    },
    {
      id: "mongodb",
      name: "MongoDB",
      icon: "SiMongodb",
      level: 55,
      description:
        "NoSQL document database for flexible data modeling. Used with MongoDB Atlas cloud hosting in the API Demonstration project.",
      projectIds: [7],
    },
    {
      id: "websockets",
      name: "WebSockets",
      icon: "FaServer",
      level: 58,
      description:
        "Real-time bidirectional communication for live streaming, chat, and training updates. Used in Shadow Instructor and North-Star.",
      projectIds: [4, 10],
    },
    {
      id: "rest-api",
      name: "REST API Design",
      icon: "FaServer",
      level: 74,
      description:
        "Designing typed REST APIs with proper auth guards, rate limiting, Zod validation, and clean error contracts across full-stack apps and serverless routers.",
      projectIds: [2, 3, 4, 7, 14, 18, 19, 21],
    },
  ],
  machinelearning: [
    {
      id: "python",
      name: "Python",
      icon: "FaPython",
      level: 74,
      description:
        "Core language for AI/ML, backend development, and data science. Used across 8+ projects for everything from FastAPI backends to deep learning pipelines.",
      projectIds: [2, 3, 4, 5, 6, 9, 10, 11, 14, 18, 19],
    },
    {
      id: "llms",
      name: "LLMs & Agentic AI",
      icon: "FaRobot",
      level: 80,
      description:
        "Building sophisticated agentic workflows using Gemini 3.0/2.5, LLaMA 3.3 70B, Groq, and local Ollama models. Prompt engineering, tool-calling, and multi-turn conversation design.",
      projectIds: [2, 10, 11, 12, 14, 18, 19],
    },
    {
      id: "agentic",
      name: "Agentic Architectures",
      icon: "FaBrain",
      level: 72,
      description:
        "Designing Dual-Agent and Multi-Agent state machines - interview simulation (Shadow Instructor), autonomous CI/CD healing (Arbiter), HITL commerce (Swiggy Nexus), and local enterprise routing (Prism).",
      projectIds: [10, 11, 18, 19],
    },
    {
      id: "langgraph",
      name: "LangGraph",
      icon: "FaBrain",
      level: 62,
      description:
        "Building stateful, multi-step AI agent graphs with branching logic, tool nodes, HITL interrupts, and conditional edges for DebateBot, Arbiter, and Swiggy Nexus.",
      projectIds: [2, 11, 18],
    },
    {
      id: "mcp",
      name: "MCP",
      icon: "FaServer",
      level: 58,
      description:
        "Model Context Protocol clients and mock servers for deterministic tool calling. Swiggy Nexus stages Food, Instamart, and Dineout through 35 MCP tools with HITL before writes.",
      projectIds: [18],
    },
    {
      id: "prompt-engineering",
      name: "Prompt Engineering",
      icon: "FaRobot",
      level: 75,
      description:
        "Crafting system prompts, few-shot examples, chain-of-thought reasoning, and structured output schemas across all AI projects.",
      projectIds: [2, 10, 11, 12, 14, 18, 19],
    },
    {
      id: "rag",
      name: "RAG",
      icon: "FaBrain",
      level: 62,
      description:
        "Retrieval-Augmented Generation for grounding LLM responses in domain documents - Utility indexing, Ishani chat, and Prism role-filtered hybrid retrieval.",
      projectIds: [13, 14, 19],
    },
    {
      id: "ollama",
      name: "Ollama",
      icon: "FaServer",
      level: 60,
      description:
        "Local LLM runtime for offline inference. Prism runs embeddings (nomic-embed-text) and generation (qwen2.5) entirely on-device with no cloud LLM calls.",
      projectIds: [19],
    },
    {
      id: "chroma",
      name: "Chroma",
      icon: "FaBrain",
      level: 58,
      description:
        "Embedded vector store for RAG. Prism indexes five enterprise domains plus session uploads and filters chunks by RBAC role metadata before generation.",
      projectIds: [19],
    },
    {
      id: "scikit-learn",
      name: "Scikit-Learn",
      icon: "SiScikitlearn",
      level: 60,
      description:
        "Traditional ML algorithms - Random Forest, SVM, model evaluation, and preprocessing pipelines. Achieved 76% accuracy on NASA Kepler data.",
      projectIds: [4, 9],
    },
    {
      id: "tensorflow",
      name: "TensorFlow",
      icon: "SiTensorflow",
      level: 48,
      description:
        "Building and deploying CNN and Vision Transformer models for medical image classification and anomaly detection.",
      projectIds: [6, 9],
    },
    {
      id: "pytorch",
      name: "PyTorch",
      icon: "SiPytorch",
      level: 45,
      description:
        "Neural network training for object detection models. Used for YOLO v11 fine-tuning in the Threat Detection System.",
      projectIds: [5],
    },
    {
      id: "deep-learning",
      name: "Deep Learning",
      icon: "FaBrain",
      level: 48,
      description:
        "CNNs, Vision Transformers, EfficientNetV2, and YOLO architectures for image classification, object detection, and medical imaging.",
      projectIds: [5, 6],
    },
    {
      id: "opencv",
      name: "OpenCV",
      icon: "SiOpencv",
      level: 55,
      description:
        "Computer vision library for image processing, video analysis, and real-time frame manipulation in PosePro and Threat Detection.",
      projectIds: [3, 5],
    },
    {
      id: "mediapipe",
      name: "MediaPipe",
      icon: "FaBrain",
      level: 52,
      description:
        "Google's perception framework for real-time pose detection, landmark tracking, and angle computation in PosePro.",
      projectIds: [3],
    },
    {
      id: "computer-vision",
      name: "Computer Vision",
      icon: "FaEye",
      level: 52,
      description:
        "Image classification, object detection (YOLO), pose estimation (MediaPipe), DICOM analysis, and real-time video processing.",
      projectIds: [3, 5, 6],
    },
    {
      id: "data-analysis",
      name: "Data Analysis",
      icon: "FaChartLine",
      level: 58,
      description:
        "Exploratory data analysis, statistical modeling, and visualization with Pandas, NumPy, Matplotlib, and Seaborn.",
      projectIds: [4, 9],
    },
  ],
  devops: [
    {
      id: "docker",
      name: "Docker",
      icon: "SiDocker",
      level: 55,
      description:
        "Containerized execution environments for secure, isolated testing of untrusted code in Arbiter's CI/CD healing pipeline.",
      projectIds: [11],
    },
    {
      id: "git",
      name: "Git & GitHub",
      icon: "FaGitAlt",
      level: 80,
      description:
        "Version control, branching strategies, pull requests, and collaborative team workflows across solo builds and multi-contributor repos like CSI MIT-WPU.",
      projectIds: [1, 2, 3, 4, 5, 7, 10, 11, 12, 13, 16, 17, 18, 19, 20, 21],
    },
    {
      id: "vercel",
      name: "Vercel",
      icon: "SiVercel",
      level: 71,
      description:
        "Serverless deployment platform with preview deployments, rewrites, edge/API functions, and analytics. Hosts 7+ live projects including csimitwpu.com.",
      projectIds: [1, 10, 11, 12, 13, 16, 18, 20, 21],
    },
    {
      id: "seo",
      name: "Technical SEO & AEO",
      icon: "SiGooglechrome",
      level: 64,
      description:
        "Build-time SPA prerendering, JSON-LD @graph schemas, dynamic sitemaps, IndexNow submission, llms.txt, and Agentic Resource Discovery (ard.json).",
      projectIds: [21, 20, 1],
    },
    {
      id: "github-actions",
      name: "GitHub Actions",
      icon: "FaGitAlt",
      level: 50,
      description:
        "CI/CD pipeline automation - automated testing, builds, and deployment triggers. Core infrastructure for Arbiter's healing workflows.",
      projectIds: [11],
    },
    {
      id: "rust",
      name: "Rust",
      icon: "SiRust",
      level: 48,
      description:
        "Systems language for secure local services - powers Aegis vault crypto, key derivation, and the Tauri backend shell.",
      projectIds: [17],
    },
    {
      id: "tauri",
      name: "Tauri",
      icon: "SiTauri",
      level: 52,
      description:
        "Lightweight desktop runtime pairing a web frontend with a Rust core. Used to ship Aegis as a Windows-native password vault.",
      projectIds: [17],
    },
    {
      id: "groq",
      name: "Groq",
      icon: "FaRobot",
      level: 55,
      description:
        "Ultra-fast LLM inference platform for real-time AI responses. Powers Ishani's assistant and Swiggy Nexus tool-calling with llama-3.3-70b.",
      projectIds: [14, 18],
    },
  ],
};

export const skillCategories = [
  { id: "all", label: "All" },
  { id: "webdev", label: "Web Development" },
  { id: "machinelearning", label: "AI & ML" },
  { id: "devops", label: "DevOps & Tools" },
];

// Helper: Get a flat list of all skills, with projectIds unioned from project.skillIds
export function getAllSkills() {
  const fromProjects = new Map();
  for (const project of projects) {
    for (const skillId of project.skillIds || []) {
      if (!fromProjects.has(skillId)) fromProjects.set(skillId, new Set());
      fromProjects.get(skillId).add(project.id);
    }
  }

  return Object.values(skills)
    .flat()
    .map((skill) => {
      const linked = fromProjects.get(skill.id);
      if (!linked || linked.size === 0) return skill;
      const merged = new Set([...(skill.projectIds || []), ...linked]);
      return { ...skill, projectIds: [...merged] };
    });
}

/** Average proficiency per skill category for overview bars. */
export function getSkillCategoryAverages() {
  return skillCategories
    .filter((cat) => cat.id !== "all")
    .map((cat) => {
      const list = skills[cat.id] || [];
      const level = list.length
        ? Math.round(list.reduce((sum, skill) => sum + skill.level, 0) / list.length)
        : 0;
      return { label: cat.label, level };
    });
}

// Helper: Find a skill by ID
export function getSkillById(skillId) {
  return getAllSkills().find((s) => s.id === skillId) || null;
}

// Helper: Get skills used by a project (by project ID)
export function getSkillsForProject(projectId) {
  return getAllSkills().filter((s) => s.projectIds.includes(projectId));
}

// Helper: Get the category label for a skill
export function getSkillCategory(skillId) {
  for (const [catId, catSkills] of Object.entries(skills)) {
    if (catSkills.some((s) => s.id === skillId)) {
      const cat = skillCategories.find((c) => c.id === catId);
      return cat ? cat.label : catId;
    }
  }
  return "";
}

// Helper: Get the category ID for a skill
export function getSkillCategoryId(skillId) {
  for (const [catId, catSkills] of Object.entries(skills)) {
    if (catSkills.some((s) => s.id === skillId)) {
      return catId;
    }
  }
  return "";
}
