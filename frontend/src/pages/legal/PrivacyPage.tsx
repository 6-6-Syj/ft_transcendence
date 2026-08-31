import { LegalLayout, H2, P, UL, Strong, Code, Mail } from "./LegalLayout";

// Mirror of docs/legal/privacy-policy.md (the canonical source).
export function PrivacyPage(): JSX.Element {
  return (
    <LegalLayout title="Privacy Policy" updated="25 July 2026">
      <P>
        Blindspot is an online chess game built by the <Strong>Beyond the Board</Strong> team as a
        student project at 42. This page explains what personal data we hold about you, why we have
        it, and what you can do about it. We've tried to keep it short and in plain language.
      </P>
      <P>If something here isn't clear, reach out to the Beyond the Board team.</P>

      <H2>Who's responsible for your data</H2>
      <P>
        Blindspot is a non-commercial student project. The people responsible for it are the Beyond
        the Board development team, and any question about your data goes to them.
      </P>

      <H2>What we collect</H2>
      <P>
        <Strong>When you create an account</Strong>
      </P>
      <UL>
        <li>a username — you choose it (letters, numbers, <Code>_</Code> and <Code>-</Code> only)</li>
        <li>an email address</li>
        <li>
          a password. We never store this in plain text. It's scrambled before it ever reaches the
          database, so even we can't read it back.
        </li>
      </UL>
      <P>
        If you sign in with Google instead, we receive the basic profile information Google returns
        (your email and a provider account id) so we can create or match your account. We don't get
        your Google password.
      </P>
      <P>
        <Strong>When you play</Strong>
      </P>
      <UL>
        <li>your games against other players: who played, the result, the moves, and when it happened</li>
        <li>your friends list</li>
        <li>the messages you send through the in-app chat</li>
      </UL>
      <P>
        <Strong>Behind the scenes</Strong>
      </P>
      <UL>
        <li>
          sign-in tokens. A short-lived one lives in your browser while you're using the app; a
          longer-lived one is kept in a cookie that page scripts can't read, and on our side we only
          keep a scrambled copy of it.
        </li>
        <li>the date you signed up.</li>
      </UL>
      <P>
        We don't collect anything you don't give us. No tracking pixels, no analytics, no advertising
        IDs.
      </P>

      <H2>A word about games against the computer</H2>
      <P>
        The bot itself runs in your browser: the engine that picks its moves is compiled to
        WebAssembly and thinks locally, so nothing you do against it is analysed on our side.
      </P>
      <P>
        The game around it is still refereed by the server, exactly like a game against a human — it
        checks that every move is legal and keeps the position while you play. That practice game is
        stored temporarily, and it is deleted as soon as the game ends or you leave it. It never
        appears in your game history.
      </P>

      <H2>Why we use your data</H2>
      <UL>
        <li>to create and run your account</li>
        <li>to sign you in and keep you signed in</li>
        <li>to let you play against other people, and to show your game history</li>
        <li>to power the friends list and chat</li>
        <li>to send you the occasional account email (verifying your address, resetting your password)</li>
      </UL>
      <P>That's it. We don't use it for anything else.</P>

      <H2>Cookies</H2>
      <P>
        We use exactly one cookie: <Code>refreshToken</Code>. It's what keeps you logged in between
        visits. Other sites can't make use of it, and the page's own scripts can't read it. The token
        the app actually signs your requests with is kept only in memory — never written to disk —
        and is re-issued from that cookie whenever the page reloads.
      </P>
      <P>No third-party cookies, no ad cookies.</P>

      <H2>Who we share it with</H2>
      <P>
        We don't sell, rent, or trade your data. It stays on our server, with two exceptions needed
        to make the app work:
      </P>
      <UL>
        <li>
          <Strong>Email delivery.</Strong> When we send you an account email, your address is passed
          to our email provider (Resend) so they can deliver it.
        </li>
        <li>
          <Strong>Google sign-in.</Strong> If you choose to sign in with Google, that exchange happens
          with Google under their own privacy terms.
        </li>
      </UL>

      <H2>How long we keep it</H2>
      <P>
        Account data stays for as long as your account exists. Practice games against the bot are
        deleted as soon as they're over. Expired sign-in tokens are rotated out and dropped
        automatically as you use the app.
      </P>

      <H2>Your rights</H2>
      <P>You can:</P>
      <UL>
        <li>
          <Strong>See your data.</Strong> Your profile page shows the information we hold about you —
          your username, email, the date you joined, and your game history.
        </li>
        <li>
          <Strong>Correct it.</Strong> Edit your username or email from your profile at any time.
        </li>
        <li>
          <Strong>Have it erased.</Strong> Write to us at <Mail /> and we'll delete your account and
          the data attached to it.
        </li>
      </UL>

      <H2>Keeping it safe</H2>
      <P>
        Passwords are hashed with bcrypt, and sign-in tokens are hashed too, so even a database leak
        wouldn't hand anyone a working session. The refresh cookie is set HttpOnly and
        SameSite=strict. In production, all traffic goes over HTTPS.
      </P>

      <H2>Contact</H2>
      <P>
        Questions about your data go to the Beyond the Board team, at <Mail /> — this is a 42 student
        project, not a company.
      </P>
    </LegalLayout>
  );
}
