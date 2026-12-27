/** The Library's contents. Add your own entries by copying a line. */
export type Lib = "p5" | "turtle" | "python";
export interface Doc {
  lib: Lib; group: string; name: string; use: string; about: string;
  /** Lines shown as the example. For p5 these run inside draw() unless they define it themselves. */
  example: string; link: string;
}
type Row = [use: string, about: string, example: string, link?: string];

const P5_LINK = (n: string) => `https://p5js.org/reference/p5/${n}/`;
const STRIVE = "https://github.com/StriveMath/p5.learn.js";
const T_LINK = (n: string) => `https://docs.python.org/3/library/turtle.html#turtle.${n}`;

const p5: Record<string, Row[]> = {
  "Start here": [
    ["setup()", "Runs once at the start. Create your canvas and set starting values here.", "def setup():\n  createCanvas(400, 400)\n  background(\"skyblue\")"],
    ["draw()", "Runs over and over, about 60 times a second. Put anything that moves here.", "def setup():\n  createCanvas(400, 400)\n\ndef draw():\n  background(\"black\")\n  circle(frameCount % 400, 200, 50)"],
    ["createCanvas(width, height)", "Makes the drawing area. (0, 0) is the bottom-left corner, and y goes up.", "def setup():\n  createCanvas(400, 300)\n  background(\"lightgreen\")"],
    ["background(colour)", "Fills the whole canvas. Call it first in draw() to wipe the last frame.", "background(\"tomato\")"],
    ["drawTickAxes()", "Draws a numbered grid, so you can read off coordinates.", "drawTickAxes()", STRIVE],
    ["coordinateMode(mode)", "Chooses where (0, 0) is: BOTTOM_LEFT (normal) or TOP_LEFT (like most p5 tutorials).", "def setup():\n  coordinateMode(TOP_LEFT)\n  createCanvas(400, 400)\n\ndef draw():\n  background(\"white\")\n  circle(50, 50, 60)", STRIVE],
    ["frameRate(fps)", "Sets how many times draw() runs each second.", "def setup():\n  createCanvas(400, 400)\n  frameRate(5)\n\ndef draw():\n  background(random(255))"],
    ["noLoop()", "Stops draw() from repeating. loop() starts it again.", "background(\"gold\")\nnoLoop()"],
    ["loop()", "Starts draw() repeating again after noLoop().", "def setup():\n  createCanvas(400, 400)\n  noLoop()\n\ndef draw():\n  background(random(255), 100, 200)\n\ndef mousePressed():\n  loop()"],
  ],
  "Shapes": [
    ["circle(x, y, diameter)", "Draws a circle centred on (x, y).", "circle(200, 200, 100)"],
    ["square(x, y, size)", "Draws a square from its corner.", "square(100, 100, 150)"],
    ["rect(x, y, width, height)", "Draws a rectangle. Add a fifth number for rounded corners.", "rect(100, 120, 200, 100, 20)"],
    ["ellipse(x, y, width, height)", "Draws an oval centred on (x, y).", "ellipse(200, 200, 250, 120)"],
    ["line(x1, y1, x2, y2)", "Draws a straight line between two points.", "strokeWeight(5)\nline(50, 50, 350, 300)"],
    ["triangle(x1, y1, x2, y2, x3, y3)", "Joins three points into a triangle.", "triangle(100, 100, 300, 100, 200, 300)"],
    ["quad(x1, y1, x2, y2, x3, y3, x4, y4)", "Joins four points into a four-sided shape.", "quad(100, 100, 320, 130, 280, 300, 80, 260)"],
    ["point(x, y)", "Draws a dot. Use strokeWeight() to make it bigger.", "strokeWeight(20)\npoint(200, 200)"],
    ["arc(x, y, width, height, start, stop)", "Draws part of an oval. Angles are in degrees.", "arc(200, 200, 200, 200, 0, 270, PIE)"],
    ["star(x, y, size)", "Draws a five-pointed star.", "fill(\"gold\")\nstar(200, 200, 200)", STRIVE],
    ["arrow(x1, y1, x2, y2)", "Draws an arrow from the first point to the second.", "arrow(100, 100, 300, 250)", STRIVE],
    ["beginShape()", "Starts a custom shape. Add corners with vertex(), then call endShape().", "beginShape()\nvertex(100, 100)\nvertex(300, 100)\nvertex(250, 200)\nvertex(200, 300)\nendShape(CLOSE)"],
    ["vertex(x, y)", "Adds a corner between beginShape() and endShape().", "beginShape()\nvertex(80, 80)\nvertex(320, 120)\nvertex(200, 320)\nendShape(CLOSE)"],
    ["endShape(CLOSE)", "Finishes a custom shape. CLOSE joins the end back to the start.", "noFill()\nbeginShape()\nvertex(80, 80)\nvertex(320, 80)\nvertex(200, 300)\nendShape(CLOSE)"],
    ["rectMode(mode)", "Makes rect() and square() use CENTER or CORNER for (x, y).", "rectMode(CENTER)\nsquare(200, 200, 150)"],
    ["ellipseMode(mode)", "Makes circle() and ellipse() use CENTER or CORNER for (x, y).", "ellipseMode(CORNER)\ncircle(100, 100, 150)"],
  ],
  "Colour": [
    ["fill(colour)", "Sets the inside colour of shapes and text. Use a name, a hex code or red, green, blue (0-255).", "fill(255, 100, 0)\ncircle(200, 200, 150)"],
    ["noFill()", "Leaves shapes empty inside.", "noFill()\ncircle(200, 200, 150)"],
    ["stroke(colour)", "Sets the outline colour.", "stroke(\"red\")\nstrokeWeight(8)\ncircle(200, 200, 150)"],
    ["noStroke()", "Removes the outline.", "noStroke()\nfill(\"teal\")\ncircle(200, 200, 150)"],
    ["strokeWeight(size)", "Sets how thick lines and outlines are.", "strokeWeight(12)\nline(50, 200, 350, 200)"],
    ["color(red, green, blue)", "Makes a colour you can store in a variable. A fourth number sets see-through (0-255).", "c = color(200, 50, 250, 120)\nfill(c)\ncircle(160, 200, 150)\ncircle(240, 200, 150)"],
    ["lerpColor(colour1, colour2, amount)", "Mixes two colours. An amount of 0 gives the first and 1 gives the second.", "for i in range(8):\n  fill(lerpColor(color(\"red\"), color(\"blue\"), i / 7))\n  rect(i * 50, 150, 50, 100)"],
    ["colorMode(HSB)", "Switches to hue, saturation and brightness. Good for rainbows.", "colorMode(HSB)\nfill(frameCount % 360, 100, 100)\ncircle(200, 200, 200)"],
  ],
  "Text": [
    ["text(message, x, y)", "Writes words or numbers on the canvas.", "textSize(40)\ntext(\"Hello!\", 100, 200)"],
    ["textSize(size)", "Sets how big text is.", "textSize(80)\ntext(\"Big\", 100, 180)"],
    ["textAlign(across, up)", "Sets how text sits around (x, y), for example CENTER, CENTER.", "textSize(40)\ntextAlign(CENTER, CENTER)\ntext(\"Middle\", 200, 200)"],
    ["textFont(font)", "Changes the font.", "textFont(\"Georgia\")\ntextSize(50)\ntext(\"Fancy\", 100, 200)"],
    ["textStyle(style)", "Makes text NORMAL, BOLD or ITALIC.", "textStyle(BOLD)\ntextSize(50)\ntext(\"Bold\", 100, 200)"],
    ["textWidth(message)", "Tells you how wide some text will be.", "textSize(30)\ntext(textWidth(\"Hello\"), 100, 200)"],
  ],
  "Move and turn": [
    ["translate(x, y)", "Moves (0, 0) to a new place for everything drawn after it.", "translate(200, 200)\ncircle(0, 0, 100)"],
    ["rotate(degrees)", "Turns everything drawn after it around (0, 0). Translate first to spin in place.", "translate(200, 200)\nrotate(frameCount)\nrectMode(CENTER)\nsquare(0, 0, 150)"],
    ["scale(amount)", "Makes everything drawn after it bigger or smaller.", "translate(200, 200)\nscale(2)\ncircle(0, 0, 50)"],
    ["push()", "Remembers the current position, angle and colours. pop() brings them back.", "push()\nfill(\"red\")\ntranslate(100, 100)\ncircle(0, 0, 80)\npop()\ncircle(300, 300, 80)"],
    ["pop()", "Goes back to how things were at the last push().", "push()\ntranslate(200, 200)\nrotate(45)\nsquare(0, 0, 80)\npop()\nsquare(20, 20, 80)"],
  ],
  "Mouse": [
    ["mouseX", "How far across the mouse is.", "circle(mouseX, 200, 60)"],
    ["mouseY", "How far up the mouse is.", "circle(200, mouseY, 60)"],
    ["mouseIsPressed", "True while a mouse button is held down.", "if mouseIsPressed:\n  fill(\"red\")\nelse:\n  fill(\"white\")\ncircle(200, 200, 100)"],
    ["mousePressed()", "Runs once each time the mouse is clicked.", "size = 50\n\ndef setup():\n  createCanvas(400, 400)\n\ndef draw():\n  background(\"skyblue\")\n  circle(200, 200, size)\n\ndef mousePressed():\n  global size\n  size += 20"],
    ["mouseReleased()", "Runs when the mouse button is let go.", "c = \"white\"\n\ndef setup():\n  createCanvas(400, 400)\n\ndef draw():\n  background(c)\n\ndef mousePressed():\n  global c\n  c = \"red\"\n\ndef mouseReleased():\n  global c\n  c = \"white\""],
    ["mouseDragged()", "Runs again and again while you drag.", "def setup():\n  createCanvas(400, 400)\n  background(\"white\")\n  fill(\"purple\")\n\ndef draw():\n  pass\n\ndef mouseDragged():\n  circle(mouseX, mouseY, 20)"],
  ],
  "Keyboard": [
    ["keyIsDown(keyCode)", "True while a key is held. Best for smooth movement. Try LEFT_ARROW, RIGHT_ARROW, UP_ARROW or DOWN_ARROW.", "x = 200\n\ndef setup():\n  createCanvas(400, 400)\n\ndef draw():\n  global x\n  background(\"skyblue\")\n  if keyIsDown(LEFT_ARROW):\n    x -= 4\n  if keyIsDown(RIGHT_ARROW):\n    x += 4\n  circle(x, 200, 60)"],
    ["keyPressed()", "Runs once each time a key is pressed.", "y = 100\n\ndef setup():\n  createCanvas(400, 400)\n\ndef draw():\n  background(\"skyblue\")\n  circle(200, y, 60)\n\ndef keyPressed():\n  global y\n  if keyCode == UP_ARROW:\n    y += 30"],
    ["keyReleased()", "Runs when a key is let go.", "last = \"\"\n\ndef setup():\n  createCanvas(400, 400)\n\ndef draw():\n  background(\"white\")\n  textSize(40)\n  text(last, 150, 200)\n\ndef keyReleased():\n  global last\n  last = key"],
    ["key", "The letter or name of the last key pressed.", "textSize(60)\ntext(key, 100, 200)"],
    ["keyCode", "The number of the last key pressed. Compare it with names like UP_ARROW, ENTER or ESCAPE.", "textSize(60)\ntext(keyCode, 100, 200)"],
    ["keyIsPressed", "True while any key is held down.", "if keyIsPressed:\n  background(\"gold\")"],
  ],
  "Numbers and time": [
    ["random(low, high)", "Picks a random decimal. Give it a list to pick one item. If you write import random, use random.random() instead.", "frameRate(3)\ncircle(random(50, 350), random(50, 350), 60)"],
    ["dist(x1, y1, x2, y2)", "Measures the distance between two points. Handy for collisions.", "circle(200, 200, 100)\nif dist(mouseX, mouseY, 200, 200) < 50:\n  background(\"gold\")"],
    ["linmap(value, low1, high1, low2, high2)", "Changes a number from one range to another. This is p5's map().", "size = linmap(mouseX, 0, 400, 10, 300)\ncircle(200, 200, size)", STRIVE],
    ["constrain(value, low, high)", "Keeps a number between two limits.", "circle(constrain(mouseX, 100, 300), 200, 60)"],
    ["bounce(low, high, speed)", "Gives a number that goes steadily back and forth.", "circle(bounce(50, 350, 3), 200, 60)", STRIVE],
    ["wave(low, high, speed)", "Gives a number that goes smoothly back and forth.", "circle(200, wave(50, 350, 3), 60)", STRIVE],
    ["lerp(start, stop, amount)", "Finds a value part-way between two numbers.", "circle(lerp(50, 350, 0.5), 200, 60)"],
    ["noise(x)", "Gives smooth randomness from 0 to 1. Good for clouds and hills.", "for x in range(0, 400, 5):\n  rect(x, 0, 5, noise(x * 0.01) * 300)"],
    ["sin(degrees)", "Sine of an angle, from -1 to 1.", "circle(200, 200 + sin(frameCount * 2) * 100, 50)"],
    ["cos(degrees)", "Cosine of an angle, from -1 to 1.", "circle(200 + cos(frameCount) * 100, 200 + sin(frameCount) * 100, 40)"],
    ["frameCount", "How many times draw() has run.", "textSize(50)\ntext(frameCount, 100, 200)"],
    ["millis()", "Milliseconds since the sketch started.", "textSize(40)\ntext(int(millis() / 1000), 150, 200)"],
    ["width", "The canvas width.", "circle(width / 2, 200, 80)"],
    ["height", "The canvas height.", "circle(200, height / 2, 80)"],
    ["windowWidth", "The width of the whole preview. Use with windowHeight for a full-size canvas.", "def setup():\n  createCanvas(windowWidth, windowHeight)\n  background(\"plum\")"],
    ["windowHeight", "The height of the whole preview.", "def setup():\n  createCanvas(windowWidth, windowHeight)\n  background(\"khaki\")"],
  ],
  "Pictures, sound and controls": [
    ["loadImage(file, name)", "Loads a picture from Assets. Do this in setup(), then use it as assets[name].", "def setup():\n  createCanvas(400, 400)\n  loadImage(\"assets/cat.png\", \"cat\")\n\ndef draw():\n  background(\"white\")\n  image(assets[\"cat\"], 100, 100, 200, 200)"],
    ["image(picture, x, y, width, height)", "Draws a loaded picture.", "def setup():\n  createCanvas(400, 400)\n  loadImage(\"assets/cat.png\", \"cat\")\n\ndef draw():\n  background(\"white\")\n  image(assets[\"cat\"], mouseX, mouseY, 80, 80)"],
    ["loadSound(file, name)", "Loads a sound from Assets. Play it with assets[name].play().", "def setup():\n  createCanvas(400, 400)\n  loadSound(\"assets/pop.wav\", \"pop\")\n\ndef draw():\n  background(\"white\")\n  text(\"Click me\", 170, 200)\n\ndef mousePressed():\n  assets[\"pop\"].play()", "https://p5js.org/reference/p5.sound/loadSound/"],
    ["createSlider(min, max, start)", "Adds a slider. Read it with .value().", "def setup():\n  global slider\n  createCanvas(400, 400)\n  slider = createSlider(10, 300, 100)\n  slider.position(20, 40)\n\ndef draw():\n  background(\"skyblue\")\n  circle(200, 200, slider.value())"],
    ["createButton(label)", "Adds a button. Give .mousePressed() a function to run.", "c = \"white\"\n\ndef setup():\n  createCanvas(400, 400)\n  b = createButton(\"Change\")\n  b.position(20, 50)\n  b.mousePressed(change)\n\ndef draw():\n  background(c)\n\ndef change():\n  global c\n  c = random([\"red\", \"gold\", \"teal\"])"],
    ["createVector(x, y)", "Stores x and y together. You can add vectors and multiply them by a number.", "p = createVector(100, 100) + createVector(50, 80)\ncircle(p.x, p.y, 60)"],
  ],
  "3D": [
    ["createCanvas(width, height, WEBGL)", "Makes a 3D canvas. (0, 0) is in the middle.", "def setup():\n  createCanvas(400, 400, WEBGL)\n\ndef draw():\n  background(\"white\")\n  rotateY(frameCount)\n  box(120)", P5_LINK("createCanvas")],
    ["box(width, height, depth)", "Draws a 3D box.", "def setup():\n  createCanvas(400, 400, WEBGL)\n\ndef draw():\n  background(\"white\")\n  rotateX(30)\n  rotateY(frameCount)\n  box(150, 80, 100)"],
    ["sphere(radius)", "Draws a ball.", "def setup():\n  createCanvas(400, 400, WEBGL)\n\ndef draw():\n  background(\"white\")\n  sphere(100)"],
    ["orbitControl()", "Lets you drag to look around.", "def setup():\n  createCanvas(400, 400, WEBGL)\n\ndef draw():\n  background(\"white\")\n  orbitControl()\n  box(120)"],
  ],
};

const T = "import turtle\nt = turtle.Turtle()\n";
const turtle: Record<string, Row[]> = {
  "Start here": [
    ["import turtle", "Loads turtle. Then make a turtle with turtle.Turtle().", T + "t.forward(100)", "https://docs.python.org/3/library/turtle.html"],
    ["t.shape(name)", "Changes how the turtle looks: \"turtle\", \"arrow\", \"circle\", \"square\", \"triangle\" or \"classic\".", T + "t.shape(\"turtle\")"],
    ["t.speed(number)", "Sets the speed from 1 (slow) to 10 (fast). 0 is the fastest.", T + "t.speed(1)\nt.forward(100)\nt.speed(10)\nt.forward(100)"],
    ["turtle.done()", "Goes on the last line. Keeps the window ready for clicks and keys.", T + "t.circle(50)\nturtle.done()"],
  ],
  "Move": [
    ["t.forward(distance)", "Moves ahead. t.fd() is the short name.", T + "t.forward(150)"],
    ["t.backward(distance)", "Moves back without turning. t.bk() is the short name.", T + "t.backward(150)", T_LINK("back")],
    ["t.right(degrees)", "Turns clockwise. t.rt() is the short name.", T + "for i in range(4):\n  t.forward(100)\n  t.right(90)"],
    ["t.left(degrees)", "Turns anticlockwise. t.lt() is the short name.", T + "for i in range(3):\n  t.forward(100)\n  t.left(120)"],
    ["t.goto(x, y)", "Goes straight to a point. (0, 0) is the middle.", T + "t.goto(100, 80)"],
    ["t.setx(x)", "Moves across only.", T + "t.setx(120)"],
    ["t.sety(y)", "Moves up or down only.", T + "t.sety(120)"],
    ["t.setheading(degrees)", "Faces a direction: 0 is right, 90 is up, 180 is left and 270 is down.", T + "t.setheading(90)\nt.forward(100)"],
    ["t.home()", "Goes back to the middle, facing right.", T + "t.goto(100, 100)\nt.home()"],
    ["t.circle(radius)", "Draws a circle. Add a second number to draw only part of it.", T + "t.circle(80)\nt.circle(40, 180)"],
    ["t.undo()", "Takes back the last thing the turtle did.", T + "t.forward(100)\nt.left(90)\nt.forward(50)\nt.undo()"],
  ],
  "Pen and colour": [
    ["t.penup()", "Lifts the pen, so moving doesn't draw.", T + "t.penup()\nt.goto(-100, 50)\nt.pendown()\nt.forward(100)"],
    ["t.pendown()", "Puts the pen down to draw again.", T + "t.penup()\nt.forward(50)\nt.pendown()\nt.forward(50)"],
    ["t.pensize(width)", "Sets how thick the line is.", T + "t.pensize(10)\nt.forward(100)"],
    ["t.color(colour)", "Sets the line and fill colours. Give two colours to set them separately.", T + "t.color(\"red\", \"gold\")\nt.begin_fill()\nt.circle(50)\nt.end_fill()"],
    ["t.pencolor(colour)", "Sets only the line colour.", T + "t.pencolor(\"blue\")\nt.circle(50)"],
    ["t.fillcolor(colour)", "Sets only the fill colour.", T + "t.fillcolor(\"pink\")\nt.begin_fill()\nt.circle(50)\nt.end_fill()"],
    ["t.begin_fill()", "Starts recording a shape to colour in.", T + "t.color(\"green\")\nt.begin_fill()\nfor i in range(4):\n  t.forward(80)\n  t.left(90)\nt.end_fill()"],
    ["t.end_fill()", "Colours in the shape drawn since begin_fill().", T + "t.color(\"orange\")\nt.begin_fill()\nfor i in range(5):\n  t.forward(150)\n  t.right(144)\nt.end_fill()"],
    ["turtle.colormode(255)", "Lets you use red, green and blue numbers from 0 to 255.", T + "turtle.colormode(255)\nt.color(120, 40, 200)\nt.pensize(8)\nt.forward(100)"],
    ["t.dot(size, colour)", "Draws a filled dot where the turtle is.", T + "t.dot(60, \"purple\")"],
    ["t.stamp()", "Leaves a copy of the turtle's shape behind.", T + "t.shape(\"turtle\")\nt.penup()\nfor i in range(4):\n  t.stamp()\n  t.forward(50)"],
    ["t.write(message, font=...)", "Writes text at the turtle.", T + "t.write(\"Hello\", font=(\"Arial\", 30, \"bold\"))"],
    ["t.clear()", "Rubs out this turtle's drawing but leaves the turtle where it is.", T + "t.circle(50)\nt.clear()"],
  ],
  "Turtle details": [
    ["t.hideturtle()", "Hides the turtle but keeps its drawing.", T + "t.circle(50)\nt.hideturtle()"],
    ["t.showturtle()", "Shows the turtle again.", T + "t.hideturtle()\nt.forward(80)\nt.showturtle()"],
    ["t.shapesize(tall, long)", "Stretches the turtle's shape. Handy for paddles.", T + "t.shape(\"square\")\nt.shapesize(5, 1)"],
    ["t.xcor()", "How far across the turtle is.", T + "t.forward(70)\nprint(t.xcor())"],
    ["t.ycor()", "How far up the turtle is.", T + "t.left(90)\nt.forward(70)\nprint(t.ycor())"],
    ["t.pos()", "The turtle's x and y together.", T + "t.goto(30, 40)\nprint(t.pos())"],
    ["t.heading()", "The direction the turtle faces, in degrees.", T + "t.left(45)\nprint(t.heading())"],
    ["t.distance(other)", "The distance to a point or another turtle. Handy for collisions.", T + "print(t.distance(30, 40))"],
    ["t.towards(x, y)", "The angle from the turtle to a point.", T + "t.setheading(t.towards(100, 100))\nt.forward(80)"],
  ],
  "Screen": [
    ["turtle.Screen()", "Gets the window, so you can change it or listen for keys.", T + "screen = turtle.Screen()\nscreen.bgcolor(\"lightblue\")", T_LINK("Screen")],
    ["screen.bgcolor(colour)", "Sets the background colour.", "import turtle\nscreen = turtle.Screen()\nscreen.bgcolor(\"black\")"],
    ["screen.bgpic(file)", "Uses a picture from Assets as the background.", "import turtle\nscreen = turtle.Screen()\nscreen.bgpic(\"assets/cat.png\")"],
    ["screen.setup(width, height)", "Sets the window size.", "import turtle\nscreen = turtle.Screen()\nscreen.setup(600, 400)\nscreen.bgcolor(\"plum\")"],
    ["screen.addshape(file)", "Adds a picture from Assets that a turtle can wear.", "import turtle\nscreen = turtle.Screen()\nscreen.addshape(\"assets/cat.png\")\nt = turtle.Turtle()\nt.shape(\"assets/cat.png\")", T_LINK("addshape")],
    ["screen.tracer(0)", "Turns off animation for smooth games. Draw each frame with screen.update().", "import turtle\nscreen = turtle.Screen()\nscreen.tracer(0)\nt = turtle.Turtle()\nfor i in range(200):\n  t.forward(3)\n  t.left(5)\n  screen.update()"],
    ["screen.update()", "Shows everything drawn since the last update. Use with tracer(0).", "import turtle\nscreen = turtle.Screen()\nscreen.tracer(0)\nt = turtle.Turtle()\nt.circle(80)\nscreen.update()"],
  ],
  "Keys, clicks and timers": [
    ["screen.listen()", "Starts listening for key presses. Needed before keys will work.", T + "screen = turtle.Screen()\ndef go():\n  t.forward(20)\nscreen.onkeypress(go, \"Up\")\nscreen.listen()\nturtle.done()"],
    ["screen.onkeypress(function, key)", "Runs a function when a key goes down. Write the function's name without brackets.", T + "screen = turtle.Screen()\ndef turn():\n  t.left(15)\nscreen.onkeypress(turn, \"Left\")\nscreen.listen()\nturtle.done()"],
    ["screen.onkey(function, key)", "Runs a function when a key is let go.", T + "screen = turtle.Screen()\ndef jump():\n  t.sety(t.ycor() + 40)\nscreen.onkey(jump, \"space\")\nscreen.listen()\nturtle.done()"],
    ["screen.onclick(function)", "Runs a function with x and y when the window is clicked.", T + "screen = turtle.Screen()\nscreen.onclick(t.goto)\nturtle.done()"],
    ["t.onclick(function)", "Runs a function when this turtle is clicked.", T + "t.shape(\"circle\")\nt.shapesize(3)\ndef hit(x, y):\n  t.color(\"red\")\nt.onclick(hit)\nturtle.done()"],
    ["screen.ontimer(function, milliseconds)", "Runs a function once after a wait. 1000 is one second.", T + "screen = turtle.Screen()\ndef tick():\n  t.right(6)\n  screen.ontimer(tick, 200)\ntick()\nturtle.done()"],
    ["screen.textinput(title, question)", "Asks for some text.", "import turtle\nscreen = turtle.Screen()\nname = screen.textinput(\"Name\", \"Who are you?\")\nturtle.write(name)"],
    ["screen.numinput(title, question)", "Asks for a number.", T + "screen = turtle.Screen()\nn = screen.numinput(\"Size\", \"How big?\", 50)\nt.circle(n)"],
  ],
};

const py = (m: string, n: string) => `https://docs.python.org/3/library/${m}.html#${m}.${n}`;
const fn = (n: string) => `https://docs.python.org/3/library/functions.html#${n}`;
const python: Record<string, Row[]> = {
  "Basics": [
    ["print(value)", "Shows something in the output.", "print(\"Hello\", 2 + 3)", fn("print")],
    ["input(question)", "Asks a question and gives back what was typed, as text.", "name = input(\"Your name? \")\nprint(\"Hi\", name)", fn("input")],
    ["int(text)", "Turns text into a whole number.", "print(int(\"7\") + 1)", fn("int")],
    ["len(list)", "Counts the items in a list or letters in text.", "print(len(\"python\"))", fn("len")],
    ["range(start, stop, step)", "Counts for a loop. It stops before the last number.", "for i in range(0, 10, 2):\n  print(i)", fn("func-range")],
  ],
  "random": [
    ["random.randint(low, high)", "Picks a whole number. Both ends can be picked.", "import random\nprint(random.randint(1, 6))", py("random", "randint")],
    ["random.choice(list)", "Picks one item from a list.", "import random\nprint(random.choice([\"red\", \"green\", \"blue\"]))", py("random", "choice")],
    ["random.shuffle(list)", "Mixes up a list.", "import random\ncards = [1, 2, 3, 4]\nrandom.shuffle(cards)\nprint(cards)", py("random", "shuffle")],
    ["random.uniform(low, high)", "Picks a decimal number.", "import random\nprint(random.uniform(0, 1))", py("random", "uniform")],
  ],
  "time": [
    ["time.sleep(seconds)", "Waits before carrying on.", "import time\nfor i in [3, 2, 1]:\n  print(i)\n  time.sleep(0.5)\nprint(\"Go!\")", py("time", "sleep")],
    ["time.time()", "The time now, in seconds. Subtract two times to measure how long something took.", "import time\nstart = time.time()\ntime.sleep(0.5)\nprint(round(time.time() - start, 1))", py("time", "time")],
  ],
  "math": [
    ["math.sqrt(number)", "Finds the square root.", "import math\nprint(math.sqrt(81))", py("math", "sqrt")],
    ["math.pi", "The number pi.", "import math\nprint(math.pi)", py("math", "pi")],
    ["math.floor(number)", "Rounds down.", "import math\nprint(math.floor(4.9))", py("math", "floor")],
  ],
};

const nameOf = (use: string) => use.split("(")[0].replace(/^(t|screen|turtle|import)[. ]/, "");
function rows(lib: Lib, groups: Record<string, Row[]>, link: (n: string) => string): Doc[] {
  return Object.entries(groups).flatMap(([group, list]) => list.map(([use, about, example, url]) => {
    const name = lib === "python" ? use.split("(")[0] : nameOf(use);
    return { lib, group, name, use, about, example, link: url ?? link(name) };
  }));
}
export const DOCS: Doc[] = [...rows("p5", p5, P5_LINK), ...rows("turtle", turtle, T_LINK), ...rows("python", python, fn)];

/** The example as a whole program that can be run on its own. */
export function runnable(d: Doc): string {
  if (d.lib !== "p5" || /^def (setup|draw)\(/m.test(d.example)) return d.example;
  const body = d.example.split("\n").map((l) => "  " + l).join("\n");
  const bg = /^background\(/.test(d.example) ? "" : "  background(\"skyblue\")\n";
  return `def setup():\n  createCanvas(400, 400)\n\ndef draw():\n${bg}${body}\n`;
}

/** Best matches first: name starts with it, name contains it, then description. */
export function searchDocs(q: string, lib: Lib | "all"): Doc[] {
  const s = q.trim().toLowerCase();
  const pool = lib === "all" ? DOCS : DOCS.filter((d) => d.lib === lib);
  if (!s) return pool;
  const score = (d: Doc) => {
    const n = d.name.toLowerCase(), u = d.use.toLowerCase();
    if (n === s) return 0;
    if (n.startsWith(s)) return 1;
    if (u.includes(s)) return 2;
    return s.split(/\s+/).every((w) => (u + " " + d.group + " " + d.about).toLowerCase().includes(w)) ? 3 : 9;
  };
  return pool.map((d) => [score(d), d] as const).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).map(([, d]) => d);
}
