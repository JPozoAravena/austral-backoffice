# austral-backoffice

Ops and anti-fraud backoffice for the fictional fintech Monedero Austral SpA. Project context, layout and commands are in [AGENTS.md](AGENTS.md). The full bilingual README arrives in phase 8.

## Known limitations

Planned improvements, not bugs:

- **Sessions have an absolute 8 h lifetime.** There is no idle timeout.
- **No global session revocation.** Sessions cannot be listed or ended for a user as a whole (for example after disabling the account).
- **The role is cached in the session.** A role change only takes effect at the next login or when the session expires; the role is not re-read from the database on each request.
