# AI apps (LLM features)

## Crown jewels

The system prompt, the chain (steps and their order), model choice and parameters, tool definitions, few-shot examples, scoring rubrics, and any eval or reference data.

## Rules

- **The server assembles every message.** The client sends only the user's input (and an id for which feature to run). System prompts, examples and chain steps never appear in client code, props or responses.
- **No LLM API key in the client**, ever. If the product is bring-your-own-key, store the key encrypted on the server and proxy the call; calling the provider straight from the browser puts the prompt in the bundle.
- **Return the final result only.** Do not stream intermediate chain outputs (extracted clauses with internal scores, rubric JSON) to the client unless the UI shows them.
- **Errors:** never forward raw provider errors or request bodies to the client; they can echo the prompt.
- **Limits on the AI endpoint.** It protects the prompt from bulk probing and protects your bill. If the app has accounts, require sign-in and limit per user. If it has none, do not add accounts unasked: limit per IP, set a spend cap with the provider, and mention sign-in as the stronger option.

## The limit to state honestly

A server-side prompt can still leak *through the model*: users can ask it to repeat its instructions (prompt extraction). Mitigations:
- Keep secrets, keys and customer data out of prompts entirely.
- Put a random canary string in the system prompt and block or log any response that contains it.
- Tell the developer the durable moat is the chain, the data and the evals, not the prompt wording.

## Check

Run the exposure check on the build. It flags prompt-like strings ("You are a…") and client-built `role: "system"` messages. Then grep the client output for a distinctive phrase from the real prompt.
