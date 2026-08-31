# What is TypeScript?

TypeScript is a programming language developed by Microsoft. It is a superset of JavaScript. It lets you add types to variables and functions. This helps catch errors before running the code.

# Strengths and weaknesses

#### - Strengths:

- Static typing: unlike JavaScript, in TypeScript you explicitly declare the type of variables, parameters, and function return values.

- Browsers don't understand TypeScript. The code goes through a compilation step that verifies there are no errors, then translates it into JavaScript.

- TypeScript's access modifiers and interfaces can be an additional advantage when communicating APIs.


#### - Weaknesses:

- Harder to pick up compared to JavaScript.

- Requires an extra compilation step.


# Basic syntax

#### - Types:

```typescript
let var1: number = 42;
let var2: string = "forty two"
let var3: boolean = true;
```

You can also write ```let var1 = 42;```.

The use of `any` must be strictly avoided, as it cancels out all of TypeScript's safety benefits.

#### - Interfaces:

Interfaces in TypeScript are a powerful way to define contracts within the code, as well as to define custom shapes for complex data types. They let you define the specific structure that an object must follow.

```typescript
interface Player {
	username: string;
	elo: number;
	isOnline: boolean;
}

const user1: Player = {
	username: "qwerty123",
	elo: 1677,
	isOnline: true
};
```

#### - Union Types:

This is the ability for a variable to accept several different data types depending on the context (for example, a score variable that can be a number during the game, or a string like "Draw" at the end).

```typescript
let result: number | string;
result = 42;
result = "aaaa";
```

#### - Enums:

This is a closed list of defined, named choices, perfect for representing fixed categories.

```typescript
enum PieceType {
  COLOR = 'red',
  NAME = 'test',
  TYPE = 'square'
}
```

#### - Classes and modifiers:

Unlike JavaScript, TypeScript lets you protect a class's data.

```typescript
class BankAccount
{
	private balance: number = 100; // Secured: nobody can modify the balance directly

	public deposit(amount: number): void
	{
		this.balance += amount;
	}
}

const myAccount = new BankAccount();
myAccount.deposit(50); // OK (public method)

// ERROR: myAccount.balance = 999999; -> TS blocks it, cheating impossible!
```

#### Sources:
https://www.bureaudestalents.com/glossaire-tech/typescript
https://www.codeur.com/blog/differences-typescript-vs-javascript/
https://www.axopen.com/technos/versus/typescript-vs-javascript/
https://angular.fr/typescript/interface
