# Shop Helper

Shop Helper is a modular static web application for daily shop operations. Each tool is isolated so new capabilities can be added without mixing state, events, markup, or styles with the application shell.

## Current features

- Responsive application shell with desktop sidebar and mobile offcanvas navigation.
- Light and dark themes stored on the device.
- Shared Supabase authentication and connection status.
- FAQ search across title, tags, and content.
- Tag filters, recently copied templates, clipboard shortcuts, and JSON export.
- Authenticated FAQ create, update, and delete operations.
- Lens stock range checking from CSV data for separate OD/OS prescriptions.
- Searchable lens options, SPH/CYL wheel pickers, range warnings, and source details.
- QR prescription reading from camera or image, automatic OD/OS detection, manual ADD selection, and PNG export.
- Supabase Row Level Security for public reads and authenticated writes.

## Technology

- HTML5
- CSS
- JavaScript ES modules
- Bootstrap 5
- Bootstrap Icons
- jQuery 3
- Supabase JavaScript client

All libraries are loaded from a CDN. The project has no package installation or build step.

## Project structure

```text
.
├── index.html                  # Shared application shell
├── config.js                  # Browser-safe Supabase configuration
├── assets/
│   ├── css/
│   │   └── app.css            # Shell and shared component styles
│   └── js/
│       ├── app.js             # Module registry and application bootstrap
│       └── core/
│           ├── auth.js        # Shared authentication
│           ├── storage.js     # Local storage helpers
│           └── ui.js          # Theme, toast, and Bootstrap setup
├── modules/
│   ├── faq/
│       ├── faq.js             # FAQ state, view, events, and data access
│       └── faq.css            # Styles scoped to the FAQ module
│   └── lens-stock/
│       ├── data/              # CSV sources and data manifest
│       ├── lens-stock.js      # Lens parsing, stock rules, and module UI
│       ├── lens-stock.css     # Styles scoped to the lens stock module
│       └── tests.js           # Business-rule tests
│   └── prescription-reader/
│       ├── prescription-reader.js  # Module state, UI, ADD selector, and PNG export
│       ├── qr-parser.js             # Robust prescription parsing and eye detection
│       ├── qr-scanner.js            # Camera and image scanning lifecycle
│       └── tests.html               # Browser parser tests
├── supabase/
│   ├── schema.sql
│   └── seed.sql
└── faq.json                   # Legacy data backup
```

## Adding a module

Each module owns a folder under `modules/<module-id>/` and exposes a factory with the same lifecycle:

```js
export function createExampleModule(context) {
  async function mount(root) {
    // Render markup and bind namespaced events.
  }

  function unmount() {
    // Remove document/window events and module state.
  }

  return { mount, unmount };
}
```

To register it:

1. Import its factory in `assets/js/app.js`.
2. Add its metadata to the `modules` array.
3. Add one navigation link to `index.html` with a matching `data-module` and hash.
4. Load the module stylesheet in `index.html`.

Shared concerns such as auth, toast, theme, storage, and database client belong in `assets/js/core/`. Business-specific behavior stays inside its module folder.

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in SQL Editor.
3. Run `supabase/seed.sql` to import the existing templates.
4. Create an admin user under **Authentication > Users**.
5. Set the project values in `config.js`:

```js
window.APP_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_ID.supabase.co",
  supabasePublishableKey: "YOUR_PUBLISHABLE_OR_ANON_KEY",
};
```

Only use a browser-safe publishable or anon key. Never expose a service-role or secret key.

## Run locally

ES modules require the application to be served over HTTP:

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000>.

## Deployment

The application can be deployed as a static site to GitHub Pages, Netlify, Vercel, or similar hosting. Deploy the repository root and keep Supabase RLS enabled.
