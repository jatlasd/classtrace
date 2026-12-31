import { describe, expect, it } from "vitest";
import { buildNoteDraft } from "./build-note-draft";
import { draftToDisplay } from "./draft-to-display";

function read(note: string) {
  const { evidenceType, topic, performance, behavior } = draftToDisplay(
    buildNoteDraft(`@Mary ${note}`),
    []
  );
  return { evidenceType, topic, performance, behavior };
}

describe("a note on several lines", () => {
  it("reads every line", () => {
    expect(read("worked on fractions\nneeded two prompts")).toMatchObject({
      topic: "fractions",
      performance: "needed support",
    });
    expect(read("disruptive at the start\nargued with a peer").behavior).toEqual(
      expect.arrayContaining(["disruption", "peer conflict"])
    );
  });

  it.each([
    ["no redirection", "argued with a peer"],
    ["did not finish", "completed independently after lunch"],
    ["worked without prompts", "refused the exit ticket"],
    ["needed number lines", "#integers"],
    ["small group", "8/10"],
  ])("reads %j then %j as two sentences would be read", (first, second) => {
    expect(read(`${first}\n${second}`)).toEqual(read(`${first}. ${second}`));
  });

  it("does not join the end of one line to the start of the next", () => {
    // "Hands on" and "task" are about the lesson, not about being on task.
    expect(read("put her hands on\ntask cards")).toEqual(
      read("put her hands on. task cards")
    );
    expect(read("no disruptive behavior\nargued with a peer").behavior).toEqual([
      "peer conflict",
    ]);
  });

  it.each([
    ["did not", "need help with fractions"],
    ["was not", "disruptive today"],
    ["wasn't", "disruptive today"],
    ["worked without", "prompts on fractions"],
  ])("never reverses %j when a pasted line wraps before %j", (first, second) => {
    expect(read(`${first}\n${second}`)).toEqual(read(`${first} ${second}`));
  });

  it("does not carry an answer of no into the next line", () => {
    expect(read("asked to join in, said no\nargued with a peer").behavior).toContain(
      "peer conflict"
    );
  });

  it("stays unclear when no line says enough", () => {
    expect(read("sat down\nopened a book").behavior).toEqual(
      read("sat down. opened a book").behavior
    );
    expect(read("sat down\nopened a book").performance).toEqual(
      read("sat down. opened a book").performance
    );
  });
});
