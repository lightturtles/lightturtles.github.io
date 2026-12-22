---
layout: post
title: "You're Underutilizing Your Serial Port (Part 4): HIL Testing and Host-as-Hardware"
date: 2026-12-01
type: article
subjects:
  - firmware
  - tooling
  - debugging
venue: Embedded Edit
excerpt: >
  Part 4 turns the serial port into a testing tool: running end-to-end
  tests of real production code on real hardware with a few serial
  commands, and letting your host computer stand in for sensors and
  other devices your MCU thinks it's talking to.
documents:
  - title: "You're Underutilizing Your Serial Port, Part 4 (PDF)"
    url: /assets/youre-underutilizing-your-serial-port-p4/youre_underutilizing_your_serial_port_p4.pdf
    type: pdf
---

*Originally published on [The Embedded Edit](https://www.embeddededit.com/article/uart-hil-testing-host-device-simulation).*

[Part 2]({% post_url 2026-11-04-youre-underutilizing-your-serial-port-part-2-controlling-your-mcu %}) and [Part 3]({% post_url 2026-11-10-youre-underutilizing-your-serial-port-part-3-remote-control-firmware-updates-and-python-lua %}) were about control and configuration. Part 4 moves on to the last category: **testing and debugging**.

The first technique is a lightweight form of **hardware-in-the-loop testing**. Testing a requirement like "when the button is pressed, increment the motor speed" sounds like it needs a robot arm and a tachometer. But your MCU only sees the world through peripheral registers, messages, and data, and a serial command can read or write any of those. Two commands, `press_button` and `motor get speed`, are enough to test your real production code on a real MCU. `press_button` only needs to copy whatever the firmware already does when the button is pressed: set the same flag the ISR sets, push the same event onto the queue, or (after a small refactor) call the same `handle_button_press()` function. That covers everything except the wires, for the cost of a few serial commands.

```c
void gpio_isr(void)
{
    if( /* button pin is high/low */ ) button_was_pressed = true;
}

// "press_button" serial command
void press_button(uint8_t argc, char ** argv)
{
    button_was_pressed = true;
}

// main loop
while(1)
{
    if( button_was_pressed )
    {
        /* Increment motor speed */
        button_was_pressed = false;
    }
}
```

The second technique runs the other direction: **your host computer simulates hardware**. Swap the code that talks to a real I2C light sensor for code that sends `i2c rd 4B 00` to the host and reads back a simulated value. Put both versions behind a function pointer and you can switch between real and simulated hardware on the fly.

![Top: an MCU reads a register from an I2C light sensor. Bottom: the MCU instead sends "i2c rd 4B 00" over UART to the host, which replies "23"]({{ '/assets/youre-underutilizing-your-serial-port-p4/serial_port_p4_00_host_light_sensor.png' | relative_url }})

That small change makes our protocol a bit more complicated. Notifications, commands, and replies can now each travel in *either* direction.

![Sequence diagram. Before: notifications and replies go MCU to host, commands go host to MCU. Now: all three can go either way]({{ '/assets/youre-underutilizing-your-serial-port-p4/serial_port_p4_01_sequence_diagram.png' | relative_url }})
{: style="text-align:center;"}

Replies now need identifiers, since several tasks might be waiting on the host at the same time. A task waiting for simulated data should yield instead of blocking, and let the command parser tell it when the data arrives. On the host side, you'll need a small server to route the MCU's messages to the right program: notifications to your dashboard, replies to your terminal, and data requests to the simulator. (This is the one application where the Scrutiny debugger isn't a great fit, because its protocol is entirely host-initiated.)

![A server on the host receives "adc_ch1 718", "Calibrating ADC...", and "i2c rd 4B 00" from the MCU and routes them to a plotting dashboard, a command terminal, and a simulation-data program, which answers "23"]({{ '/assets/youre-underutilizing-your-serial-port-p4/serial_port_p4_02_server.png' | relative_url }})

With just the MCU and a serial link, you can test that about 90% of your system works before you ever touch the real hardware.

[Read the full article →](https://www.embeddededit.com/article/uart-hil-testing-host-device-simulation)
