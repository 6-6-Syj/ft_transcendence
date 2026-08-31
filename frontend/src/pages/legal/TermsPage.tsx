import { LegalLayout, H2, P, UL, Mail } from "./LegalLayout";

// Mirror of docs/legal/terms-of-service.md (the canonical source).
export function TermsPage(): JSX.Element {
  return (
    <LegalLayout title="Terms of Service" updated="25 July 2026">
      <P>
        These are the ground rules for using Blindspot. By creating an account or playing, you're
        agreeing to them. If you don't agree, that's fine — just don't use the service.
      </P>
      <P>
        One thing up front: Blindspot is a student project built by the Beyond the Board team at 42,
        not a commercial product. Please treat it that way.
      </P>

      <H2>Who can use it</H2>
      <P>
        You need to be able to enter into an agreement to use the service, and we ask for one account
        per person.
      </P>

      <H2>Your account</H2>
      <P>
        You pick a username and a password, and keeping that password to yourself is on you. (You can
        also sign in with Google, in which case Google handles the login.) Use a real email address —
        we use it to verify your account and to let you reset your password. If you think someone's
        using your account without your say-so, write to us at <Mail />.
      </P>
      <P>Whatever happens under your account is your responsibility.</P>

      <H2>Fair play</H2>
      <P>It's a chess site, so here's the obvious rule: don't cheat.</P>
      <UL>
        <li>No engines or outside help during games against other people.</li>
        <li>Don't try to fake results, stats, or rankings.</li>
      </UL>
      <P>
        Worth knowing how this actually works under the hood: in games between two human players, the
        server is the referee. It checks every move and is the only thing that writes down the result
        — your browser can't just claim a win. Games against the practice bot don't count toward
        anything — the server still checks the moves, there's just nothing to gain by cheating there.
      </P>

      <H2>Be decent</H2>
      <P>
        Don't use the service to harass, threaten, or abuse other people. Keep the in-app chat civil:
        no spam, no threats, no hateful or offensive content. Don't try to break, overload, or probe
        the service for weaknesses, and leave other users' accounts and data alone.
      </P>
      <P>Usernames can't impersonate someone else or contain offensive content.</P>

      <H2>Content and ownership</H2>
      <P>
        Blindspot's code and assets belong to the Beyond the Board team. You keep whatever rights you
        already have to the content you create (such as your chat messages); by sending it through the
        service you allow us to store and display it as needed to run the app.
      </P>

      <H2>No guarantees</H2>
      <P>
        The service is provided "as is." It might go down, lose data, or do something unexpected —
        it's a student project under active development. We don't promise it'll always be up or
        bug-free, and as far as the law allows, we're not on the hook for losses that come from using
        it.
      </P>

      <H2>Suspending or closing accounts</H2>
      <P>
        We can suspend or remove an account that breaks these rules. If you want to stop using
        Blindspot, simply stop signing in — or ask us at <Mail /> to delete your account and its
        data.
      </P>

      <H2>Changes to these terms</H2>
      <P>
        We'll update these as the project moves along. If you keep using the service after a change,
        that counts as accepting the new version.
      </P>

      <H2>Governing law</H2>
      <P>
        As a project developed at 42 in France, these terms are read under French law.
      </P>

      <H2>Contact</H2>
      <P>
        Questions go to the Beyond the Board team, at <Mail /> — this is a 42 student project, not a
        company.
      </P>
    </LegalLayout>
  );
}
