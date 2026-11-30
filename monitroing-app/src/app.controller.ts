import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
  @Get('/users')
  getUsers(): string {
    //Create a Dummy users and return that into API Response'
    const dummyUsers = [
      { id: 1, name: 'John Doe' },
      { id: 2, name: 'Jane Smith' }
    ];
    return JSON.stringify(dummyUsers);
  }

  @Get('test-error')
  getError(): string {
    // Simulate an error for testing purposes
    throw new Error('Server Crash');
  }
}
