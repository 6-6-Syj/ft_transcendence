import { useNavigate } from "react-router-dom";
import { Button } from "../components/Button"

export function HomePage(): JSX.Element {
  const navigate = useNavigate();

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4">
        <h1 className="font-bold text-2xl text-tavern-gold ">
          TRANSCENDENCE
        </h1>

        <p className="mt-4 text-4xl text-tavern-cream font-bold text-center">
          Play beyond <br />the <span className="text-tavern-gold">Blindspot</span>
        </p>

        <div className="mt-8 flex flex-col flex-wrap justify-center gap-4 sm:flex-row">
          <Button onClick={() => navigate("/login")}>Log in</Button>
          <Button onClick={() => navigate("/register")}>Sign in</Button>
        </div>
    </div>
  );
}