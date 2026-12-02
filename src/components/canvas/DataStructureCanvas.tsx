/**
 * Multi-Data-Structure Reactive Stage
 * Renders all active containers (vectors, ordered sets/multisets, stacks, queues, maps,
 * 2D matrices, and 3D DP tensors) in a clean, scrollable debugger grid.
 */

import React from 'react';
import type { DPTraceSnapshot } from '../../types/dp';
import { ArrayWidget } from './ArrayWidget';
import { OrderedSetWidget } from './OrderedSetWidget';
import { MatrixWidget } from './MatrixWidget';
import { Tensor3DWidget } from './Tensor3DWidget';
import { StackWidget } from './StackWidget';
import { QueueWidget } from './QueueWidget';
import { MapWidget } from './MapWidget';

interface DataStructureCanvasProps {
  snapshot?: DPTraceSnapshot;
}

export const DataStructureCanvas: React.FC<DataStructureCanvasProps> = ({ snapshot }) => {
  if (!snapshot) {
    return (
      <div className="empty-state-box">
        <h3>Ready to trace C++</h3>
        <p>
          Edit the code on the left or choose a preset, then press{' '}
          <span className="inline-mono">Ctrl + Enter</span> to run and step through execution.
        </p>
      </div>
    );
  }

  const arrays = Object.values(snapshot.arrays || {});
  const sets = Object.values(snapshot.sets || {});
  const matrices = Object.values(snapshot.matrices || {});
  const tensors = Object.values(snapshot.tensors || {});
  const stacks = Object.values(snapshot.stacks || {});
  const queues = Object.values(snapshot.queues || {});
  const maps = Object.values(snapshot.maps || {});

  const totalContainers =
    arrays.length +
    sets.length +
    matrices.length +
    tensors.length +
    stacks.length +
    queues.length +
    maps.length;

  if (totalContainers === 0) {
    return (
      <div className="empty-state-box">
        <h3>No containers declared on this step</h3>
        <p>
          Scalar variables and loop counters are tracked in the <strong>Variables</strong> table
          above. Step forward to inspect vectors, multisets, stacks, queues, maps, matrices, or 3D
          tensors as they are created.
        </p>
      </div>
    );
  }

  return (
    <div className="structures-grid">
      {arrays.map((arr) => (
        <ArrayWidget key={arr.name} state={arr} pointers={snapshot.pointers} />
      ))}

      {sets.map((s) => (
        <OrderedSetWidget key={s.name} state={s} />
      ))}

      {stacks.map((st) => (
        <StackWidget key={st.name} state={st} />
      ))}

      {queues.map((q) => (
        <QueueWidget key={q.name} state={q} />
      ))}

      {maps.map((mp) => (
        <MapWidget key={mp.name} state={mp} />
      ))}

      {matrices.map((mat) => (
        <MatrixWidget key={mat.name} state={mat} />
      ))}

      {tensors.map((ten) => (
        <Tensor3DWidget key={ten.name} state={ten} />
      ))}
    </div>
  );
};
