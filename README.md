# Celenica 2.0 registration

The published site uses the real database (Supabase) with Google sign-in.

The offline demo (pretend sign-in and payments, data stays in the browser): open `index.html` from your computer, or add `?demo` to the site address. No build step or install.

Tests: `node --test` (rules), `python tests/e2e.py` (demo click-through), `python tests/e2e_live.py` (connected site against the SQL in a local PostgreSQL), `sh database/test/run.sh` (database rules).

Layout: `config.js` settings, `css/` look, `js/rules/` logic, `js/data/` storage and database calls, `js/ui/` building blocks, `js/views/` screens, `database/` SQL, `tools/` turns a backup file into restore SQL.
