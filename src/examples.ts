export interface CodeExample {
  name: string;
  category: string;
  code: string;
}

export const examples: CodeExample[] = [
  // ---- Closures ----
  {
    name: 'Counter Closure',
    category: 'Closure',
    code: `function makeCounter() {
  var count = 0;
  return function increment() {
    count = count + 1;
    return count;
  };
}

var counter = makeCounter();
console.log(counter()); // 1
console.log(counter()); // 2
console.log(counter()); // 3`,
  },
  {
    name: 'Loop Closure Trap',
    category: 'Closure',
    code: `for (var i = 0; i < 3; i++) {
  setTimeout(function log() {
    console.log(i);
  }, 0);
}
// Prints 3, 3, 3 — not 0, 1, 2!`,
  },

  // ---- Event Loop ----
  {
    name: 'Classic Event Loop',
    category: 'Event Loop',
    code: `console.log("Start");

setTimeout(function timer() {
  console.log("Timeout");
}, 0);

Promise.resolve("Resolved").then(function onFulfilled(val) {
  console.log(val);
});

console.log("End");
// Start → End → Resolved → Timeout`,
  },
  {
    name: 'Promise Chain',
    category: 'Event Loop',
    code: `console.log("1");

Promise.resolve("A").then(function first(val) {
  console.log(val);
  return "B";
}).then(function second(val) {
  console.log(val);
});

Promise.resolve("C").then(function third(val) {
  console.log(val);
});

console.log("2");
// 1 → 2 → A → C → B`,
  },
  {
    name: 'Microtask vs Macrotask',
    category: 'Event Loop',
    code: `setTimeout(function macro1() {
  console.log("macro 1");
}, 0);

queueMicrotask(function micro1() {
  console.log("micro 1");
});

setTimeout(function macro2() {
  console.log("macro 2");
}, 0);

queueMicrotask(function micro2() {
  console.log("micro 2");
});

console.log("sync");
// sync → micro 1 → micro 2 → macro 1 → macro 2`,
  },

  // ---- this Binding ----
  {
    name: 'Method vs Function this',
    category: 'this Binding',
    code: `var obj = {
  name: "Alice",
  greet: function greet() {
    console.log(this.name);
  }
};

obj.greet();          // "Alice" — this = obj

var fn = obj.greet;
fn();                 // undefined — this = undefined`,
  },
  {
    name: 'call / apply / bind',
    category: 'this Binding',
    code: `function greet(greeting) {
  console.log(greeting + ", " + this.name);
}

var alice = { name: "Alice" };
var bob = { name: "Bob" };

greet.call(alice, "Hello");    // "Hello, Alice"
greet.apply(bob, ["Hi"]);      // "Hi, Bob"

var greetAlice = greet.bind(alice);
greetAlice("Hey");             // "Hey, Alice"`,
  },
  {
    name: 'new Operator',
    category: 'this Binding',
    code: `function Person(name, age) {
  this.name = name;
  this.age = age;
}

var alice = new Person("Alice", 30);
console.log(alice.name); // "Alice"
console.log(alice.age);  // 30`,
  },
  {
    name: 'Arrow vs Regular this',
    category: 'this Binding',
    code: `var obj = {
  value: 42,
  regular: function regular() {
    console.log(this.value);
  },
  arrow: function wrapper() {
    var inner = () => {
      console.log(this.value);
    };
    inner();
  }
};

obj.regular(); // 42 — this = obj
obj.arrow();   // 42 — arrow captures this from wrapper`,
  },

  // ---- Error Handling ----
  {
    name: 'Try / Catch / Finally',
    category: 'Error Handling',
    code: `function riskyOp(x) {
  if (x < 0) {
    throw "Negative value!";
  }
  return x * 2;
}

try {
  console.log(riskyOp(5));   // 10
  console.log(riskyOp(-1));  // throws
  console.log("unreachable");
} catch (err) {
  console.log("Caught: " + err);
} finally {
  console.log("Cleanup done");
}`,
  },

  // ---- Async/Await ----
  {
    name: 'Basic Async/Await',
    category: 'Async/Await',
    code: `async function fetchData() {
  console.log("Fetching...");
  var data = await Promise.resolve("Hello");
  console.log("Got:", data);
  return data;
}

fetchData();
console.log("Sync end");
// Sync end → Fetching... → Got: Hello`,
  },
  {
    name: 'Sequential Awaits',
    category: 'Async/Await',
    code: `async function process() {
  var a = await Promise.resolve("A");
  console.log(a);
  var b = await Promise.resolve("B");
  console.log(b);
  console.log("Done:", a + b);
}

process();
console.log("After call");
// After call → A → B → Done: AB`,
  },
  {
    name: 'Async + Event Loop',
    category: 'Async/Await',
    code: `async function run() {
  console.log("1 - async start");
  var val = await Promise.resolve("resolved");
  console.log("3 -", val);
}

console.log("0 - sync start");
run();
console.log("2 - sync end");
// 0 → 1 → 2 → 3`,
  },

  // ---- Recursion ----
  {
    name: 'Fibonacci',
    category: 'Recursion',
    code: `function fib(n) {
  if (n <= 1) return n;
  return fib(n - 1) + fib(n - 2);
}

var result = fib(5);
console.log(result); // 5`,
  },
  {
    name: 'Factorial',
    category: 'Recursion',
    code: `function factorial(n) {
  if (n <= 1) return 1;
  return n * factorial(n - 1);
}

console.log(factorial(5)); // 120`,
  },
];
