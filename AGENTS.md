<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Application architecture
- Keep task status transitions and admin authorization in the database, with RLS on user data, because client-side checks are not a security boundary.
- Store authorization roles in a dedicated role table rather than on account or profile records, because client-editable profile fields must never grant privileges.
- Closed-app alarms come from the Capacitor shell (capacitor.config.ts loads the published site) scheduling device local notifications in src/lib/native-alarms.ts, because browsers cannot ring when closed.
