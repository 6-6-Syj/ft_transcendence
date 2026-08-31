Meeting

rust / wasm presentation
algorithm explanation

Excalidraw architecture

PA:
- Remote: websockets will be doable!
- Challenges:
    time management -> server side
    timer
    rules: Do we use an external lib? or recode it? TS for PA?
    connection / disconnection issue (socket.io)

=> for the rules and move validation, do we use an external lib or code it ourselves?

Jessy:
  - NEST.js: good for the back -> remote + structuring for a group project
  - Prisma to follow

=> goal: prisma doc and to be validated + NestJS basics + swagger doc (probably useful) + socket.io

Morgan:
 - React + tailwind: the most convenient for us, wasm is compatible
 - a REACT canvas with babylon.js inside

=> React basics, and try to start linking with jmagand

Matteo:
  - Babylon.js: documentation done

=> fill in the canvas to connect it to react, API doc + possibility of a first-person view

Olivier:
  - first wasm implementation ok

=> Lay the foundations of the web worker + figure out how we handle the bab -> wasm -> serv communication for each move, a fen?


STACK:
- Nest.js -> back:   Node.js is the JavaScript runtime on the server side. It is a
low-level platform

  NestJS is a framework that runs on Node.js. It brings an opinionated
  architecture (modules, controllers, services, dependency injection),
  similar to Angular or Spring Boot. It generates structured and scalable code,
  ideal for team projects.

- Front: tailwind + react + vite
- Rust wasm -> minimax algo
- prisma?
- node -> socket.io

Modules:
Oliv -> AI (2pts) -> finishable by mid-June
Jessy -> Prisma (basic db) + start of the back with Morgan
Matteo -> Babylon.js
Morgan -> Basic react setup + link with Jessy
PA -> start of move validation in TS?

Deliverable for Wednesday June 3rd: a react page that reacts with babylon and wasm, a clear db schema
basic implementation for db / back / front
