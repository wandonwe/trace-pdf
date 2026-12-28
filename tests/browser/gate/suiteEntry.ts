import { checkFigureCaptionMask } from '../figureCaptionMask';
import { checkShadedPanel } from '../shadedPanel';
import { checkSharedSourceLine } from '../sharedSourceLine';
import { checkTurnedCells } from '../turnedCells';
import { checkWrapFlow } from '../wrapFlow';
import { runSuite } from './runSuite';

void runSuite([
	['sharedSourceLine', checkSharedSourceLine],
	['figureCaptionMask', checkFigureCaptionMask],
	['turnedCells', checkTurnedCells],
	['shadedPanel', checkShadedPanel],
	['wrapFlow', checkWrapFlow]
]);
