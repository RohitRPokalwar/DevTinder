/**
 * FILE: utils/PriorityQueue.js
 * SUMMARY: A priority queue built on a binary heap stored in an array.
 * The comparator decides what comes out first (default: biggest, a max-heap).
 *   enqueue O(log n)   dequeue O(log n)   peek O(1)   fromArray O(n)
 * Used by routes/user.routes.js to rank the feed by compatibility score.
 */
class PriorityQueue {
  constructor(comparator = (a, b) => a > b) {
    this.heap = [];
    this.comparator = comparator;
  }

  size() {
    return this.heap.length;
  }

  isEmpty() {
    return this.size() === 0;
  }

  peek() {
    return this.isEmpty() ? null : this.heap[0];
  }

  // Builds a heap from a whole array in O(n). This is faster than adding the
  // items one by one (O(n log n)): start from the last parent and sink each one down.
  static fromArray(items, comparator) {
    const pq = new PriorityQueue(comparator);
    pq.heap = [...items];
    for (let i = Math.floor(pq.heap.length / 2) - 1; i >= 0; i--) {
      pq.sinkDown(i);
    }
    return pq;
  }

  enqueue(value) {
    this.heap.push(value);
    this.bubbleUp(this.size() - 1);
  }

  dequeue() {
    if (this.isEmpty()) return null;
    if (this.size() === 1) return this.heap.pop();
    
    const top = this.heap[0];
    this.heap[0] = this.heap.pop();
    this.sinkDown(0);
    return top;
  }

  bubbleUp(index) {
    while (index > 0) {
      let parentIdx = Math.floor((index - 1) / 2);
      if (this.comparator(this.heap[index], this.heap[parentIdx])) {
        // Swap
        let temp = this.heap[index];
        this.heap[index] = this.heap[parentIdx];
        this.heap[parentIdx] = temp;
        index = parentIdx;
      } else {
        break;
      }
    }
  }

  sinkDown(index) {
    let lastIdx = this.size() - 1;
    while (true) {
      let leftIdx = 2 * index + 1;
      let rightIdx = 2 * index + 2;
      let swapIdx = null;

      if (leftIdx <= lastIdx) {
        if (this.comparator(this.heap[leftIdx], this.heap[index])) {
          swapIdx = leftIdx;
        }
      }

      if (rightIdx <= lastIdx) {
        if (
          (swapIdx === null && this.comparator(this.heap[rightIdx], this.heap[index])) ||
          (swapIdx !== null && this.comparator(this.heap[rightIdx], this.heap[leftIdx]))
        ) {
          swapIdx = rightIdx;
        }
      }

      if (swapIdx === null) break;

      // Swap
      let temp = this.heap[index];
      this.heap[index] = this.heap[swapIdx];
      this.heap[swapIdx] = temp;
      index = swapIdx;
    }
  }
}

module.exports = PriorityQueue;
