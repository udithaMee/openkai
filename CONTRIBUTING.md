# Contributing to OpenKai

Thank you for your interest in contributing to OpenKai! This document provides guidelines for contributing.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/yourusername/openkai.git`
3. Install dependencies: `bun install`
4. Set up the database: see [README.md](README.md#quick-start)
5. Create a feature branch: `git checkout -b feature/your-feature`

## Development Setup

### Prerequisites
- **Bun 1.2+** - JavaScript runtime
- **Docker Desktop** - for PostgreSQL
- **PostgreSQL 15** - runs in Docker

### Running Locally
```bash
# Start PostgreSQL
cd docker && POSTGRES_PASSWORD=yourpassword POSTGRES_PORT=5433 docker compose up -d postgres
cd ..

# Start with hot reload
bun run dev

# Run tests
bun test
```

## Code Style

- **ES Modules** - use `import`/`export`, not `require`
- **Bun runtime** - use Bun APIs where beneficial
- **No TypeScript** - plain JavaScript with JSDoc comments where helpful
- **Consistent naming** - camelCase for variables/functions, PascalCase for classes

## Submitting Changes

### Pull Requests

1. Create a feature branch from `main`
2. Make your changes with clear, focused commits
3. Run tests: `bun test`
4. Run the health check: `bun run health`
5. Push to your fork and open a PR

### Commit Messages

Use clear, descriptive commit messages:
- `Add memory export/import tools`
- `Fix temporal query date parsing`
- `Update PostgreSQL schema for new table`

### What to Include in PRs

- Description of what changed and why
- Any new MCP tools should include tool definitions in `src/server/tools/`
- Database schema changes need a migration in `docker/postgres/migrations/`
- Test coverage for new features

## Reporting Issues

- Use GitHub Issues
- Include steps to reproduce
- Include error messages and logs
- Mention your environment (OS, Bun version, PostgreSQL version)

## Architecture Guidelines

### Adding New Memory Modules

1. Create the module in `src/server/memory/`
2. Export functions from `src/server/memory/index.js`
3. Add tool definitions in `src/server/tools/`
4. Add database tables in `docker/postgres/init.sql`

### Database Changes

- Always add new tables/columns via `init.sql` updates
- Use migrations in `docker/postgres/migrations/` for schema changes
- All queries use parameterized inputs (no string interpolation)

## Security

- Never commit `.env` files or credentials
- Use environment variables for all secrets
- All user input must be validated (see `src/server/utils/validation.js`)
- Report security issues privately via GitHub Security Advisories

## License

By contributing to OpenKai, you agree that your contributions will be licensed under the MIT License.
