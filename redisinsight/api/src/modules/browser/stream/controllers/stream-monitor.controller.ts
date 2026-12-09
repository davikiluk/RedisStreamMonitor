import {
  Body,
  Controller,
  Post,
  UseInterceptors,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ApiRedisInstanceOperation } from 'src/decorators/api-redis-instance-operation.decorator';
import {
  GetStreamMonitorDto,
  GetStreamMonitorResponse,
} from 'src/modules/browser/stream/dto';
import { StreamMonitorService } from 'src/modules/browser/stream/services/stream-monitor.service';
import { BrowserClientMetadata } from 'src/modules/browser/decorators/browser-client-metadata.decorator';
import { ApiQueryRedisStringEncoding } from 'src/common/decorators';
import { ClientMetadata } from 'src/common/models';
import { BrowserSerializeInterceptor } from 'src/common/interceptors';
import { BrowserBaseController } from 'src/modules/browser/browser.base.controller';

@ApiTags('Browser: Streams')
@UseInterceptors(BrowserSerializeInterceptor)
@Controller('streams')
@UsePipes(new ValidationPipe({ transform: true }))
export class StreamMonitorController extends BrowserBaseController {
  constructor(private service: StreamMonitorService) {
    super();
  }

  @Post('/monitor/get')
  @ApiRedisInstanceOperation({
    description:
      'Get Stream Monitor aggregated consumer rows: one row per consumer (already sorted by pendentes desc), the single overloaded consumer (or null) and totals computed once per distinct group.',
    statusCode: 200,
    responses: [
      {
        status: 200,
        description:
          'Returns the ordered consumer rows, the overloaded consumer name (or null) and the totals.',
        type: GetStreamMonitorResponse,
      },
    ],
  })
  @ApiQueryRedisStringEncoding()
  async getMonitor(
    @BrowserClientMetadata() clientMetadata: ClientMetadata,
    @Body() dto: GetStreamMonitorDto,
  ): Promise<GetStreamMonitorResponse> {
    return this.service.getMonitor(clientMetadata, dto);
  }
}
