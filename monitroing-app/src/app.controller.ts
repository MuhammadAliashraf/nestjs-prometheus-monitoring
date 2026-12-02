import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('users')
  getUsers() {
    return [
      { id: 1, name: 'John Doe', role: 'admin' },
      { id: 2, name: 'Jane Smith', role: 'developer' },
      { id: 3, name: 'Ali Khan', role: 'viewer' },
    ];
  }

  @Get('products')
  async getProducts() {
    await sleep(300); // 300ms wait
    return [
      { id: 101, name: 'Laptop', price: 1200 },
      { id: 102, name: 'Mechanical Keyboard', price: 150 },
      { id: 103, name: 'Monitor', price: 400 },
    ];
  }

  @Get('orders')
  async getOrders() {
    const delay = Math.floor(Math.random() * 1300) + 200; // 200ms - 1500ms random wait
    await sleep(delay);
    return {
      delayMs: delay,
      orders: [
        { orderId: 'ORD-1001', total: 1350, status: 'completed' },
        { orderId: 'ORD-1002', total: 400, status: 'pending' },
      ],
    };
  }

  @Get('slow')
  async getSlowData() {
    await sleep(2500); // 2.5s slow API
    return {
      status: 'completed',
      delayMs: 2500,
      message: 'Heavy report generated',
    };
  }

  @Get('test-error')
  getError(): string {
    throw new Error('Server Crash');
  }
}