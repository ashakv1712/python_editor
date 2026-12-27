import { PythonStudio } from "@/components/python-studio";
import { cloudReady } from "@/lib/cloud-ready";

/** The code people see the first time they open the editor. */
const code = `x = 200

def setup():
  createCanvas(400, 400)

def draw():
  global x
  background("skyblue")
  drawTickAxes()
  if keyIsDown(LEFT_ARROW):
    x -= 4
  if keyIsDown(RIGHT_ARROW):
    x += 4
  fill("gold")
  circle(x, 200, 80)
`;

export default function Page() {
  return <PythonStudio title="Python Editor" code={code} draftKey="editor" liveShare={cloudReady} share={cloudReady ? {} : undefined} />;
}
