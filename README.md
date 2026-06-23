# NL-Query Agent UI (front_com)

Frontend dashboard for natural language backtesting queries with real-time charting.

## Project Structure

```
front_com/
├── .dockerignore          # Files excluded from Docker build context
├── .env                   # Local environment variables (gitignored)
├── .env.example           # Template with required env variable names
├── .env.production        # Production environment variables
├── .gitignore             # Files and folders excluded from version control
├── Dockerfile             # Instructions to build the Docker image
├── eslint.config.js       # ESLint configuration for code linting
├── index.html             # HTML entry point loaded by the browser
├── nginx.conf             # Nginx config for serving the production build
├── package.json           # Project metadata, dependencies, and scripts
├── package-lock.json      # Locked dependency versions (committed)
├── tsconfig.json          # Base TypeScript compiler configuration
├── tsconfig.app.json      # TypeScript config specific to the app source
├── tsconfig.node.json     # TypeScript config for Node.js tooling (e.g. Vite)
├── vite.config.ts         # Vite build tool configuration
├── algo-chatbot.tar       # Docker image archive (gitignored after update)
├── dist/                  # Production build output (gitignored)
│   ├── index.html         # Minified HTML for production
│   ├── vite.svg           # Copied favicon
│   └── assets/            # Bundled JS and CSS files
│       ├── index-*.js     # Compiled JavaScript bundle
│       └── index-*.css    # Compiled stylesheet
├── node_modules/          # Installed npm packages (gitignored)
├── public/                # Static files copied as-is to dist/
│   └── vite.svg           # Favicon served at /vite.svg
└── src/                   # Application source code
    ├── App.css            # Styles for the root App component
    ├── App.d.ts           # TypeScript type declarations for App
    ├── App.jsx            # Root React component with routing/layout
    ├── Sidebar.css        # Styles for the sidebar component
    ├── Sidebar.jsx        # Sidebar UI component for navigation
    ├── cache.js           # Client-side caching utility
    ├── index.css          # Global CSS reset and base styles
    ├── main.tsx           # App bootstrap entry point (ReactDOM.createRoot)
    ├── assets/            # Static media assets
    │   └── react.svg      # React logo asset
    ├── components/        # Reusable UI components
    │   ├── AutoChart.jsx  # Auto-generated Plotly chart component
    │   ├── auth/          # Authentication-related components (empty, ready)
    │   ├── chat/          # Chat interface components (empty, ready)
    │   ├── common/        # Shared/common components (empty, ready)
    │   ├── sidebar/       # Sidebar sub-components (empty, ready)
    │   └── userguide/     # User guide / help components
    │       └── Guide.jsx  # User guide walkthrough component
    ├── context/           # React context providers (empty, ready)
    ├── hooks/             # Custom React hooks (empty, ready)
    ├── layouts/           # Page layout components (empty, ready)
    ├── pages/             # Page-level components mapped to routes
    │   └── LoginPage.jsx  # Login/authentication page
    ├── services/          # API and external service integrations
    │   └── api.ts         # API client (Axios + SSE) for backend calls
    └── utils/             # Utility/helper functions (empty, ready)
```

## Scripts

- `npm run dev` — Start development server with hot reload
- `npm run build` — Type-check and build for production
- `npm run lint` — Run ESLint checks across source files
- `npm run preview` — Preview production build locally
