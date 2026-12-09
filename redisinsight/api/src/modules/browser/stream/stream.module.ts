import { DynamicModule, Module } from '@nestjs/common';
import { RouterModule } from '@nestjs/core';
import { StreamController } from 'src/modules/browser/stream/controllers/stream.controller';
import { ConsumerController } from 'src/modules/browser/stream/controllers/consumer.controller';
import { ConsumerGroupController } from 'src/modules/browser/stream/controllers/consumer-group.controller';
import { StreamMonitorController } from 'src/modules/browser/stream/controllers/stream-monitor.controller';
import { StreamService } from 'src/modules/browser/stream/services/stream.service';
import { ConsumerService } from 'src/modules/browser/stream/services/consumer.service';
import { ConsumerGroupService } from 'src/modules/browser/stream/services/consumer-group.service';
import { StreamMonitorService } from 'src/modules/browser/stream/services/stream-monitor.service';

@Module({})
export class StreamModule {
  static register({ route }): DynamicModule {
    return {
      module: StreamModule,
      imports: [
        RouterModule.register([
          {
            path: route,
            module: StreamModule,
          },
        ]),
      ],
      controllers: [
        StreamController,
        ConsumerController,
        ConsumerGroupController,
        StreamMonitorController,
      ],
      providers: [
        StreamService,
        ConsumerService,
        ConsumerGroupService,
        StreamMonitorService,
      ],
    };
  }
}
