import { useRef } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { StoreTaskItem, type StoreTaskItemProps } from './StoreTaskItem';


export function SortableStoreTaskRow({
    dragAriaLabel,
    ...storeTaskItemProps
}: StoreTaskItemProps & { dragAriaLabel: string }) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id: storeTaskItemProps.taskId,
    });
    // The grip reorders. With dragRowWithHandle, dragging anywhere else on the row moves the task to a day.
    const pressedGrip = useRef(false);
    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.45 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            onPointerDownCapture={(event) => {
                pressedGrip.current = event.target instanceof Element && event.target.closest('[data-focus-drag-handle]') !== null;
            }}
            onDragStartCapture={(event) => {
                if (!pressedGrip.current) return;
                event.preventDefault();
                event.stopPropagation();
            }}
        >
            <StoreTaskItem
                {...storeTaskItemProps}
                dragHandle={(
                    <button
                        ref={setActivatorNodeRef}
                        type="button"
                        data-focus-drag-handle
                        {...attributes}
                        {...listeners}
                        onClick={(event) => event.stopPropagation()}
                        aria-label={dragAriaLabel}
                        title={dragAriaLabel}
                        className="h-6 w-6 cursor-grab touch-none active:cursor-grabbing rounded-md border border-transparent text-muted-foreground/80 hover:text-foreground hover:bg-muted/70 hover:border-border/70 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                        <GripVertical className="w-3 h-3" aria-hidden="true" />
                    </button>
                )}
            />
        </div>
    );
}
