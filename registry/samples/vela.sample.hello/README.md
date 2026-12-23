# vela.sample.hello

Greets by name. Use it to check that your computer can install Vela packages.

```vela
include vela.core;
include vela.sample.hello as hello;

fn main() -> Int {
    print(hello.greet("Ada"));
    return 0;
}
```

It prints `Hello, Ada!`.
