---
layout: post
title: "You're Underutilizing Your Serial Port (Part 5): Core Dumps and Single-step Debugging"
date: 2026-12-08
type: article
subjects:
  - firmware
  - tooling
  - debugging
venue: Embedded Edit
excerpt: >
  Part 5 concludes the series with two advanced debugging techniques:
  saving a "core dump" when your MCU crashes so you can print it after
  a reset, and single-stepping a Cortex-M3 (or higher) over UART, no
  debug adapter required.
documents:
  - title: "You're Underutilizing Your Serial Port, Part 5 (PDF)"
    url: /assets/youre-underutilizing-your-serial-port-p5/youre_underutilizing_your_serial_port_p5.pdf
    type: pdf
---

*Originally published on [The Embedded Edit](https://www.embeddededit.com/article/uart-core-dumps-single-step-debugging).*

[Part 4]({% post_url 2026-12-01-youre-underutilizing-your-serial-port-part-4-hil-testing-and-host-as-hardware %}) used the serial port for testing. Part 5 concludes the series with two uses that allow for some advanced **debugging**.

The first is getting a **"core dump"** from your MCU when it crashes. An MCU typically can't save as much as a desktop system would, but the core registers, the fault status registers, and the current stack frame can help pinpoint why it had to reset and which instruction was to blame. You can't count on the UART working in the middle of a HardFault (the UART code may be what crashed!), so the fault handler stores that data in a section of RAM that isn't overwritten at startup. As long as power isn't cycled, the data will still be there after the reset, ready to be printed with a command like `print_fault_data`.

![HardFault_Handler() saves the core registers, fault status registers, and current stack frame to a "Fault data" section of RAM, which is created in the linker script and marked as ".noinit"]({{ '/assets/youre-underutilizing-your-serial-port-p5/serial_port_p5_00_hardfault_handler.png' | relative_url }})

The second is **single-step debugging over UART**. Debuggers normally halt the entire processor, ISRs included, which is a problem if your system needs to keep controlling a motor or responding to network requests. Cortex-M3 and higher processors also offer "monitor-mode debugging", in which debug events like breakpoints trigger an ISR, `DebugMon_Handler()`, instead. Any ISR with a higher priority continues to run while you debug the rest of the code.

![Timeline of ISR priorities: the high-priority ISR and the CAN ISR preempt the Debug Monitor ISR, while main and the low-priority ISR are blocked by it]({{ '/assets/youre-underutilizing-your-serial-port-p5/serial_port_p5_01_debugmon_handler.png' | relative_url }})

*(Graphic from [this MCU on Eclipse article](https://mcuoneclipse.com/2025/09/25/using-can-fd-for-remote-hardware-debugging-of-cortex-m-devices/), which used CAN instead of UART.)*

Setting the `MON_STEP` bit in the DEMCR register runs exactly one more instruction before triggering the handler again, so a bare-bones debugger can be pretty small:

```c
void DebugMon_Handler(void)
{
    char c = getc();

    if( c == 's' ) /* Set "single-step" bit in DEMCR */;
    /* If c == 'c', do nothing */
}
```

You'd still need to add a way to enter the handler from the UART, plus commands for things like setting breakpoints and inspecting memory. Before you write all that yourself, though, take a look at the [MRI project](https://github.com/adamgreen/mri/tree/master) and SEGGER's [monitor-mode debugging code](https://www.segger.com/products/debug-probes/j-link/technology/monitor-mode-debugging/), which do exactly that.

The article closes with a story that puts the whole series to work: diagnosing and patching a flaky demo unit at a customer's site, from your desk, over a serial port. It's far more than just an outlet for `printf`; it's a tiny, 8-bit portal into your MCU.

[Read the full article →](https://www.embeddededit.com/article/uart-core-dumps-single-step-debugging)
