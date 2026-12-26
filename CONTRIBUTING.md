# Contributing

1. Create a branch: `git checkout -b feature/short-name`.
2. Set up the project as described in the README.
3. Add or update tests for your change.
4. Run the checks:
   - Backend: `ruff check . && pytest`
   - Frontend: `npm test && npm run build`
5. Open a pull request that says what changed and why.

Never commit `.env` files, passwords or API keys.
